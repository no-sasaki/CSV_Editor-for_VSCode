/**
 * Host <-> Webview 通信プロトコルの定義
 * 単一の正として両側から参照される
 */

export type HostToWebviewMessage =
  | {
      type: 'init';
      fileName: string;
    };

export type WebviewToHostMessage =
  | {
      type: 'ready';
    };
