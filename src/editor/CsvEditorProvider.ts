import * as vscode from 'vscode';
import { checkFileSizeLimit } from './sizeGuard';
import { parseCsv } from '../csv/parser';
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

    let currentParseResult = parseCsv(document.getText());

    const sendMeta = () => {
      const text = document.getText();
      currentParseResult = parseCsv(text);

      const savedConfig = this.context.workspaceState.get<GridConfig>(`gridConfig:${document.uri.toString()}`, {
        defaultRowHeight: 24,
        defaultColWidth: 100,
        colWidths: {},
        rowHeights: {},
        showRowNumbers: true,
        wrapText: false,
      });

      const totalRows = currentParseResult.rows.length;
      let maxCols = 0;
      for (const r of currentParseResult.rows) {
        if (r.cells.length > maxCols) maxCols = r.cells.length;
      }

      // ADR-2: メタ情報のみを送信 (1MB 未満保証)
      const payload: TableMetaPayload = {
        totalRows,
        totalCols: maxCols,
        viewOrder: Array.from({ length: totalRows }, (_, i) => i),
        dialect: currentParseResult.dialect,
        diagnostics: currentParseResult.diagnostics,
        config: savedConfig,
      };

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
