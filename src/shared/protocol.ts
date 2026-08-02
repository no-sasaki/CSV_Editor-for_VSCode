import { Dialect } from '../csv/dialect';
import { Diagnostic } from '../csv/diagnostics';

export interface GridConfig {
  defaultRowHeight: number;
  defaultColWidth: number;
  colWidths: { [colIndex: number]: number };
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

export interface TableDataPayload {
  rows: RowData[];
  viewOrder: number[];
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
  | { type: 'init'; data: TableDataPayload }
  | { type: 'updateData'; data: TableDataPayload }
  | { type: 'updateConfig'; config: GridConfig };

export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'selectionChange'; selection: SelectionStatePayload }
  | { type: 'saveConfig'; config: GridConfig };
