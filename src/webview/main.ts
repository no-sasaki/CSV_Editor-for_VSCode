import type { HostToWebviewMessage, WebviewToHostMessage } from '../shared/protocol';

interface VsCodeApi {
  postMessage(message: WebviewToHostMessage): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

const vscode = acquireVsCodeApi();

window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const message = event.data;
  if (message.type === 'init') {
    const appElement = document.getElementById('app');
    if (appElement) {
      appElement.innerHTML = `
        <div style="padding: 20px; font-family: sans-serif;">
          <h1>Hello</h1>
          <p>開いているファイル: <strong id="file-name">${message.fileName}</strong></p>
        </div>
      `;
    }
  }
});

// 初期化要求
vscode.postMessage({ type: 'ready' });
