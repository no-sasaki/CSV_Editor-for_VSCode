import * as vscode from 'vscode';
import { checkFileSizeLimit } from './sizeGuard';
import { parseCsv, ParseResult } from '../csv/parser';
import { incrementalReparse, TextChangeRange } from '../model/reparse';
import { TableMetaPayload, RowData, GridConfig, HostToWebviewMessage, WebviewToHostMessage } from '../shared/protocol';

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

    const buildMetaPayload = (parseResult: ParseResult): TableMetaPayload => {
      const savedConfig = this.context.workspaceState.get<GridConfig>(`gridConfig:${document.uri.toString()}`, {
        defaultRowHeight: 24,
        defaultColWidth: 100,
        colWidths: {},
        rowHeights: {},
        showRowNumbers: true,
        wrapText: false,
      });

      const totalRows = parseResult.rows.length;
      let maxCols = 0;
      for (const r of parseResult.rows) {
        if (r.cells.length > maxCols) maxCols = r.cells.length;
      }

      // ADR-2: isIdentityViewOrder: true により 20万行でも 1MB 未満 (約50KB) を保証
      return {
        totalRows,
        totalCols: maxCols,
        isIdentityViewOrder: true,
        dialect: parseResult.dialect,
        diagnostics: parseResult.diagnostics,
        config: savedConfig,
      };
    };

    const sendMeta = () => {
      const payload = buildMetaPayload(currentParseResult);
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

    // 指摘3: onDidChangeTextDocument に incrementalReparse を接続
    const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString()) {
        const fullText = document.getText();
        if (e.contentChanges.length > 0) {
          const change = e.contentChanges[0];
          const changeRange: TextChangeRange = {
            startOffset: change.rangeOffset,
            oldEndOffset: change.rangeOffset + change.rangeLength,
            newText: change.text,
          };
          currentParseResult = incrementalReparse(currentParseResult, fullText, changeRange);
        } else {
          currentParseResult = parseCsv(fullText);
        }
        sendMeta();
      }
    });

    webviewPanel.onDidDispose(() => {
      changeDocumentSubscription.dispose();
    });

    webviewPanel.webview.onDidReceiveMessage(async (message: WebviewToHostMessage) => {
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
