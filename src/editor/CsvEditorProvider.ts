import * as vscode from 'vscode';
import { checkFileSizeLimit, parseIfAllowed } from './sizeGuard';
import { createCrSaveWarningMessage, createEncodingWarningMessage, probeFileEncoding } from './encodingProbe';
import { SafeLogger } from './safeLogger';
import { parseCsv, ParseResult } from '../csv/parser';
import { applyContentChanges } from '../model/reparse';
import { buildTableMetaPayload } from './payloadBuilder';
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
import { executeSearchAllAsync, getReplacePreviewAsync, generateReplaceAllEditsAsync, generateReplaceOneEdit, CancellationToken } from '../search/engine';
import { createFilteredViewOrder, ColumnFilter } from '../model/filter';
import { createInjectionEdits, createInjectionPreview } from '../model/injectionProtection';
import { createSortedViewOrder, SortKey } from '../model/sort';
import { createTranslator, resolveLocale } from '../shared/i18n';

export class CsvEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = 'csv-editor.csvEditor';

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    const provider = new CsvEditorProvider(context);
    return vscode.window.registerCustomEditorProvider(CsvEditorProvider.viewType, provider, {
      webviewOptions: {
        retainContextWhenHidden: true,
      },
    });
  }

  private searchCancellationTokens = new Map<string, CancellationToken>();

  private readonly logger: SafeLogger;

  constructor(private readonly context: vscode.ExtensionContext) {
    const output = vscode.window.createOutputChannel('CSV Editor');
    context.subscriptions.push(output);
    this.logger = new SafeLogger(output);
  }

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const translator = createTranslator(resolveLocale(vscode.env.language));
    const sizeCheck = checkFileSizeLimit(document.uri, 20, translator);
    const initialParseResult = parseIfAllowed(sizeCheck, () => parseCsv(document.getText()));
    if (!initialParseResult) {
      vscode.window.showErrorMessage(sizeCheck.reason || translator.t('fileOpenFailed'));
      return;
    }

    webviewPanel.webview.options = {
      enableScripts: true,
    };

    webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview, translator.locale);

    let currentParseResult: ParseResult = initialParseResult;
    let currentTable = new Table(currentParseResult);
    let sortKeys: SortKey[] = [];
    let filters: ColumnFilter[] = [];
    const fileProbe = probeFileEncoding(document.uri, document.getText());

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
      const payload = buildTableMetaPayload(currentTable, getSavedConfig());
      const msg: HostToWebviewMessage = {
        type: 'init',
        data: payload,
      };
      webviewPanel.webview.postMessage(msg);
      if (fileProbe?.differsFromDocument) {
        webviewPanel.webview.postMessage({
          type: 'encodingWarning',
          message: createEncodingWarningMessage(fileProbe.encoding, translator),
        } satisfies HostToWebviewMessage);
      }
    };

    const sendRowsData = (startRow: number, endRow: number) => {
      const rows: RowData[] = [];
      const totalRows = currentTable.rowCount;
      const actualEndRow = Math.min(totalRows - 1, endRow);

      for (let i = startRow; i <= actualEndRow; i++) {
        const r = currentTable.getRow(i);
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

    const applyViewTransforms = () => {
      currentTable = new Table(currentParseResult);
      const hasHeader = currentParseResult.dialect.hasHeader;
      if (sortKeys.length > 0) currentTable.setViewOrder(createSortedViewOrder(currentTable, sortKeys, hasHeader));
      if (filters.length > 0) currentTable.setViewOrder(createFilteredViewOrder(currentTable, filters, hasHeader));
    };

    const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString()) {
        const fullText = document.getText();
        currentParseResult = applyContentChanges(currentParseResult, fullText, e.contentChanges);
        applyViewTransforms();
        sendMeta();
      }
    });

    webviewPanel.onDidDispose(() => {
      changeDocumentSubscription.dispose();
    });

    const willSaveSubscription = vscode.workspace.onWillSaveTextDocument((event) => {
      if (event.document.uri.toString() !== document.uri.toString() || fileProbe?.lineEnding !== 'cr') return;
      // VS Code の TextDocument は CR 単独を保持できないため、保存の前に変換を必ず知らせる。
      event.waitUntil(vscode.window.showWarningMessage(createCrSaveWarningMessage(translator)).then(() => [] as vscode.TextEdit[]));
    });

    webviewPanel.onDidDispose(() => {
      willSaveSubscription.dispose();
    });

    const applyPureEdits = async (edits: PureTextEdit[]) => {
      if (edits.length === 0) return;
      const workspaceEdit = new vscode.WorkspaceEdit();
      for (const edit of edits) {
        const startPos = document.positionAt(edit.startOffset);
        const endPos = document.positionAt(edit.endOffset);
        workspaceEdit.replace(document.uri, new vscode.Range(startPos, endPos), edit.newText);
      }
      try {
        const applied = await vscode.workspace.applyEdit(workspaceEdit);
        if (!applied) {
          this.logger.error({ category: 'workspace-edit-apply' });
          vscode.window.showErrorMessage(translator.t('editApplyFailed'));
        }
      } catch (error: unknown) {
        this.logger.error({ category: 'workspace-edit-apply', error });
        vscode.window.showErrorMessage(translator.t('editApplyFailed'));
      }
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
          await applyPureEdits(editCells(currentTable, message.params));
          break;
        case 'clearCells':
          await applyPureEdits(clearCells(currentTable, message.params));
          break;
        case 'insertRows':
          await applyPureEdits(insertRows(currentTable, message.params));
          break;
        case 'deleteRows':
          await applyPureEdits(deleteRows(currentTable, message.params));
          break;
        case 'moveRows':
          await applyPureEdits(moveRows(currentTable, message.params, getOriginalTextMemoized));
          break;
        case 'insertCols':
          await applyPureEdits(insertCols(currentTable, message.params));
          break;
        case 'deleteCols':
          await applyPureEdits(deleteCols(currentTable, message.params));
          break;
        case 'moveCols':
          await applyPureEdits(moveCols(currentTable, message.params, getOriginalTextMemoized));
          break;
        case 'paste':
          await applyPureEdits(paste(currentTable, message.params));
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
          let sentFinalProgress = false;
          const res = await generateReplaceAllEditsAsync(new Table(currentParseResult), message.scope, message.options, message.replaceText, (prog) => {
            const now = Date.now();
            const isFinalProgress = prog.processedRows >= prog.totalRows - 1;
            if (now - lastProgressTime > 100 || isFinalProgress) { // 最終値は短時間の操作でも必ず通知する
              webviewPanel.webview.postMessage({ type: 'replaceProgress', searchId: message.searchId, progress: prog });
              lastProgressTime = now;
              sentFinalProgress = isFinalProgress;
            }
          }, token);
          
          if (!token.isCanceled) {
            if (res.error) {
              webviewPanel.webview.postMessage({ type: 'replaceDone', searchId: message.searchId, error: res.error });
            } else {
              if (!sentFinalProgress) {
                webviewPanel.webview.postMessage({
                  type: 'replaceProgress',
                  searchId: message.searchId,
                  progress: { processedRows: currentParseResult.rows.length, totalRows: currentParseResult.rows.length, matchCount: res.edits.length },
                });
              }
              await applyPureEdits(res.edits);
              webviewPanel.webview.postMessage({ type: 'replaceDone', searchId: message.searchId });
            }
          }
          this.searchCancellationTokens.delete(message.searchId);
          break;
        }
        case 'replaceOne': {
          const res = generateReplaceOneEdit(currentTable, message.target, message.options, message.replaceText);
          if (res.error) {
            webviewPanel.webview.postMessage({ type: 'replaceDone', searchId: message.searchId, error: res.error });
          } else {
            if (res.edit) await applyPureEdits([res.edit]);
            webviewPanel.webview.postMessage({ type: 'replaceDone', searchId: message.searchId });
          }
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
        case 'reopenWithEncoding':
          // CustomTextEditor がアクティブなままではエンコード変更コマンドの対象がない。
          // 先に通常のテキストエディタを前面に出し、利用者が VS Code 標準の選択UIで確定する。
          await vscode.window.showTextDocument(document, { preview: false, preserveFocus: false });
          await vscode.commands.executeCommand('workbench.action.editor.changeEncoding');
          break;
        case 'sortView':
          sortKeys = message.keys;
          applyViewTransforms();
          sendMeta();
          break;
        case 'filterView':
          filters = message.filters;
          applyViewTransforms();
          sendMeta();
          break;
        case 'clearViewTransforms':
          sortKeys = [];
          filters = [];
          applyViewTransforms();
          sendMeta();
          break;
        case 'previewDelimiter': {
          const preview = parseCsv(document.getText(), { delimiter: message.delimiter });
          webviewPanel.webview.postMessage({
            type: 'delimiterPreview',
            delimiter: message.delimiter,
            rows: preview.rows.slice(0, 30).map((row) => row.cells.map((cell) => cell.value)),
          } satisfies HostToWebviewMessage);
          break;
        }
        case 'previewInjectionProtection':
          webviewPanel.webview.postMessage({ type: 'injectionPreview', changes: createInjectionPreview(currentTable) } satisfies HostToWebviewMessage);
          break;
        case 'applyInjectionProtection':
          await applyPureEdits(createInjectionEdits(currentTable, message.changes));
          break;
      }
    });
  }

  private getHtmlForWebview(webview: vscode.Webview, locale: 'en' | 'ja'): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.js')
    );

    const nonce = getNonce();

    return /* html */ `
      <!DOCTYPE html>
      <html lang="${locale}">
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
