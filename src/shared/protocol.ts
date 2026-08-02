import { Dialect } from '../csv/dialect';
import { Diagnostic } from '../csv/diagnostics';

export interface GridConfig {
  defaultRowHeight: number;
  defaultColWidth: number;
  colWidths: { [colIndex: number]: number };
  rowHeights: { [rowIndex: number]: number };
  showRowNumbers: boolean;
  wrapText: boolean;
}

export interface CellData {
  value: string;
  quoted: boolean;
  start: number;
  end: number;
}

export interface RowData {
  cells: CellData[];
  start: number;
  end: number;
}

/** Webview 初期化・メタ情報ペイロード (20万行でも 1MB 未満保証) */
export interface TableMetaPayload {
  totalRows: number;
  totalCols: number;
  /** viewOrder が [0, 1, 2...] の恒等写像であるか (配線サイズ削減) */
  isIdentityViewOrder: boolean;
  /** 非恒等時のみ送信される viewOrder */
  viewOrder?: number[];
  dialect: Dialect;
  diagnostics: Diagnostic[];
  config: GridConfig;
}

export interface SelectionStatePayload {
  focusRow: number;
  focusCol: number;
  ranges: { startRow: number; startCol: number; endRow: number; endCol: number }[];
}

export type HostToWebviewMessage =
  | { type: 'init'; data: TableMetaPayload }
  | { type: 'rowsData'; startRow: number; endRow: number; rows: RowData[] }
  | { type: 'updateConfig'; config: GridConfig };

export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'fetchRows'; startRow: number; endRow: number }
  | { type: 'selectionChange'; selection: SelectionStatePayload }
  | { type: 'saveConfig'; config: GridConfig };
