import * as vscode from 'vscode';
import { checkFileSizeLimit } from './sizeGuard';
import { parseCsv, ParseResult } from '../csv/parser';
import { applyContentChanges } from '../model/reparse';
import { buildMetaPayload } from './payloadBuilder';
import { RowData, GridConfig, HostToWebviewMessage, WebviewToHostMessage } from '../shared/protocol';
import { Table } from '../model/Table';
import { PureTextEdit } from '../model/operations/types';
import { editCells } from '../model/operations/editCells';
import { clearCells } from '../model/operations/clearCells';
import { insertRows } from '../model/operations/insertRows';
import { deleteRows } from '../model/operations/deleteRows';
import { moveRows } from '../model/operations/moveRows';
import { insertCols } from '../model/operations/insertCols';
import { deleteCols } from '../model/operations/deleteCols';
import { moveCols } from '../model/operations/moveCols';
import { paste } from '../model/operations/paste';
import { executeSearchAllAsync, getReplacePreviewAsync, generateReplaceAllEditsAsync, CancellationToken } from '../search/engine';

export class CsvEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = 'popos.csvEditor';

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    const provider = new CsvEditorProvider(context);
    return vscode.window.registerCustomEditorProvider(CsvEditorProvider.viewType, provider, {
      webviewOptions: {
        retainContextWhenHidden: true,
      },
    });
  }

  private searchCancellationTokens = new Map<string, CancellationToken>();

  constructor(private readonly context: vscode.ExtensionContext) {}

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const sizeCheck = checkFileSizeLimit(document.uri);
    if (!sizeCheck.allowed) {
      vscode.window.showErrorMessage(sizeCheck.reason || 'ファイルを開けません');
      return;
    }

    webviewPanel.webview.options = {
      enableScripts: true,
    };

    webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview);

    let currentParseResult: ParseResult = parseCsv(document.getText());

    const getSavedConfig = (): GridConfig => {
      return this.context.workspaceState.get<GridConfig>(`gridConfig:${document.uri.toString()}`, {
        defaultRowHeight: 24,
        defaultColWidth: 100,
        colWidths: {},
        rowHeights: {},
        showRowNumbers: true,
        wrapText: false,
      });
    };

    const sendMeta = () => {
      const payload = buildMetaPayload(currentParseResult, getSavedConfig());
      const msg: HostToWebviewMessage = {
        type: 'init',
        data: payload,
      };
      webviewPanel.webview.postMessage(msg);
    };

    const sendRowsData = (startRow: number, endRow: number) => {
      const rows: RowData[] = [];
      const totalRows = currentParseResult.rows.length;
      const actualEndRow = Math.min(totalRows - 1, endRow);

      for (let i = startRow; i <= actualEndRow; i++) {
        const r = currentParseResult.rows[i];
        if (r) {
          rows.push({
            cells: r.cells.map((c) => ({
              value: c.value,
              quoted: c.quoted,
              start: c.start,
              end: c.end,
            })),
            start: r.start,
            end: r.end,
          });
        }
      }

      const msg: HostToWebviewMessage = {
        type: 'rowsData',
        startRow,
        endRow: actualEndRow,
        rows,
      };

      webviewPanel.webview.postMessage(msg);
    };

    const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString()) {
        const fullText = document.getText();
        currentParseResult = applyContentChanges(currentParseResult, fullText, e.contentChanges);
        sendMeta();
      }
    });

    webviewPanel.onDidDispose(() => {
      changeDocumentSubscription.dispose();
    });

    const applyPureEdits = async (edits: PureTextEdit[]) => {
      if (edits.length === 0) return;
      const workspaceEdit = new vscode.WorkspaceEdit();
      for (const edit of edits) {
        const startPos = document.positionAt(edit.startOffset);
        const endPos = document.positionAt(edit.endOffset);
        workspaceEdit.replace(document.uri, new vscode.Range(startPos, endPos), edit.newText);
      }
      await vscode.workspace.applyEdit(workspaceEdit);
    };

    const getOriginalText = (start: number, end: number) => {
      return document.getText().substring(start, end);
    };

    webviewPanel.webview.onDidReceiveMessage(async (message: WebviewToHostMessage) => {
      // メッセージごとに一度だけテキストを取得するための遅延評価
      let memoizedText: string | null = null;
      const getOriginalTextMemoized = (start: number, end: number) => {
        if (memoizedText === null) {
          memoizedText = document.getText();
        }
        return memoizedText.substring(start, end);
      };

      switch (message.type) {
        case 'ready':
          sendMeta();
          break;
        case 'fetchRows':
          sendRowsData(message.startRow, message.endRow);
          break;
        case 'saveConfig':
          await this.context.workspaceState.update(`gridConfig:${document.uri.toString()}`, message.config);
          break;
        case 'editCells':
          await applyPureEdits(editCells(new Table(currentParseResult), message.params));
          break;
        case 'clearCells':
          await applyPureEdits(clearCells(new Table(currentParseResult), message.params));
          break;
        case 'insertRows':
          await applyPureEdits(insertRows(new Table(currentParseResult), message.params));
          break;
        case 'deleteRows':
          await applyPureEdits(deleteRows(new Table(currentParseResult), message.params));
          break;
        case 'moveRows':
          await applyPureEdits(moveRows(new Table(currentParseResult), message.params, getOriginalTextMemoized));
          break;
        case 'insertCols':
          await applyPureEdits(insertCols(new Table(currentParseResult), message.params));
          break;
        case 'deleteCols':
          await applyPureEdits(deleteCols(new Table(currentParseResult), message.params));
          break;
        case 'moveCols':
          await applyPureEdits(moveCols(new Table(currentParseResult), message.params, getOriginalTextMemoized));
          break;
        case 'paste':
          await applyPureEdits(paste(new Table(currentParseResult), message.params));
          break;
        case 'searchAll': {
          const token = new CancellationToken();
          this.searchCancellationTokens.set(message.searchId, token);
          const res = await executeSearchAllAsync(new Table(currentParseResult), message.scope, message.options, token);
          if (!token.isCanceled) {
            webviewPanel.webview.postMessage({ type: 'searchResult', searchId: message.searchId, matches: res.matches, error: res.error });
          }
          this.searchCancellationTokens.delete(message.searchId);
          break;
        }
        case 'getReplacePreview': {
          const token = new CancellationToken();
          this.searchCancellationTokens.set(message.searchId, token);
          const res = await getReplacePreviewAsync(new Table(currentParseResult), message.scope, message.options, message.replaceText, 100, token);
          if (!token.isCanceled) {
            webviewPanel.webview.postMessage({ type: 'replacePreview', searchId: message.searchId, preview: res });
          }
          this.searchCancellationTokens.delete(message.searchId);
          break;
        }
        case 'replaceAll': {
          const token = new CancellationToken();
          this.searchCancellationTokens.set(message.searchId, token);
          
          let lastProgressTime = 0;
          const res = await generateReplaceAllEditsAsync(new Table(currentParseResult), message.scope, message.options, message.replaceText, (prog) => {
            const now = Date.now();
            if (now - lastProgressTime > 100) { // 100msごとに進捗送信
              webviewPanel.webview.postMessage({ type: 'replaceProgress', searchId: message.searchId, progress: prog });
              lastProgressTime = now;
            }
          }, token);
          
          if (!token.isCanceled) {
            if (res.error) {
              webviewPanel.webview.postMessage({ type: 'replaceDone', searchId: message.searchId, error: res.error });
            } else {
              await applyPureEdits(res.edits);
              webviewPanel.webview.postMessage({ type: 'replaceDone', searchId: message.searchId });
            }
          }
          this.searchCancellationTokens.delete(message.searchId);
          break;
        }
        case 'cancelSearch': {
          const token = this.searchCancellationTokens.get(message.searchId);
          if (token) {
            token.cancel();
            this.searchCancellationTokens.delete(message.searchId);
          }
          break;
        }
      }
    });
  }

  private getHtmlForWebview(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.js')
    );

    const nonce = getNonce();

    return /* html */ `
      <!DOCTYPE html>
      <html lang="ja">
      <head>
        <meta charset="UTF-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>CSV Editor</title>
        <style>
          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            overflow: hidden;
            background-color: #1e1e1e;
          }
        </style>
      </head>
      <body>
        <div id="grid-container"></div>
        <script nonce="${nonce}" src="${scriptUri}"></script>
      </body>
      </html>
    `;
  }
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
