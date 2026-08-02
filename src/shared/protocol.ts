import { Dialect } from '../csv/dialect';
import { Diagnostic } from '../csv/diagnostics';
import { Locale } from './i18n';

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

export interface SearchScope {
  type: 'all' | 'selection' | 'row' | 'col';
  ranges?: { startRow: number; endRow: number; startCol: number; endCol: number }[];
  indices?: number[]; // row/colの場合
}

export interface SearchOptions {
  query: string;
  isRegex: boolean;
  matchCase: boolean;
  matchCell: boolean;
  locale?: Locale;
}

export interface MatchResult {
  matchIndex: number;
  matchLength: number;
  matches: string[];
}

export interface CellMatch {
  viewRowIndex: number;
  colIndex: number;
  results: MatchResult[];
}

export interface ReplacePreviewResult {
  totalCount: number;
  previews: {
    viewRowIndex: number;
    colIndex: number;
    before: string;
    after: string;
  }[];
  error?: string;
}

export interface ReplaceAllProgress {
  processedRows: number;
  totalRows: number;
  matchCount: number;
}

export type SortDirectionMessage = 'ascending' | 'descending';
export type SortValueKindMessage = 'text' | 'number' | 'date';
export interface SortKeyMessage {
  columnIndex: number;
  direction: SortDirectionMessage;
  valueKind?: SortValueKindMessage;
}
export type FilterOperatorMessage = 'equals' | 'contains' | 'startsWith' | 'endsWith' | 'regex' | 'empty' | 'notEmpty';
export interface ColumnFilterMessage {
  columnIndex: number;
  operator: FilterOperatorMessage;
  value?: string;
}
export interface InjectionPreviewChange {
  viewRowIndex: number;
  columnIndex: number;
  before: string;
  after: string;
}

export type HostToWebviewMessage =
  | { type: 'init'; data: TableMetaPayload }
  | { type: 'rowsData'; startRow: number; endRow: number; rows: RowData[] }
  | { type: 'updateConfig'; config: GridConfig }
  | { type: 'searchResult'; searchId: string; matches: CellMatch[]; error?: string }
  | { type: 'replacePreview'; searchId: string; preview: ReplacePreviewResult }
  | { type: 'replaceProgress'; searchId: string; progress: ReplaceAllProgress }
  | { type: 'replaceDone'; searchId: string; error?: string }
  | { type: 'encodingWarning'; message: string }
  | { type: 'delimiterPreview'; delimiter: string; rows: string[][] }
  | { type: 'injectionPreview'; changes: InjectionPreviewChange[] };

export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'fetchRows'; startRow: number; endRow: number }
  | { type: 'selectionChange'; selection: SelectionStatePayload }
  | { type: 'saveConfig'; config: GridConfig }
  | { type: 'editCells'; params: { viewRowIndex: number; colIndex: number; newValue: string }[] }
  | { type: 'clearCells'; params: { viewRowIndex: number; colIndex: number }[] }
  | { type: 'insertRows'; params: { viewRowIndex: number; position: 'above' | 'below'; count: number } }
  | { type: 'deleteRows'; params: { viewRowIndices: number[] } }
  | { type: 'moveRows'; params: { viewRowIndices: number[]; targetViewRowIndex: number } }
  | { type: 'insertCols'; params: { colIndex: number; position: 'left' | 'right'; count: number } }
  | { type: 'deleteCols'; params: { colIndices: number[] } }
  | { type: 'moveCols'; params: { colIndices: number[]; targetColIndex: number } }
  | { type: 'paste'; params: { startViewRowIndex: number; startColIndex: number; pasteData: string[][]; expandRowsAndCols?: boolean } }
  | { type: 'searchAll'; searchId: string; scope: SearchScope; options: SearchOptions }
  | { type: 'getReplacePreview'; searchId: string; scope: SearchScope; options: SearchOptions; replaceText: string }
  | { type: 'replaceAll'; searchId: string; scope: SearchScope; options: SearchOptions; replaceText: string }
  | { type: 'replaceOne'; searchId: string; options: SearchOptions; replaceText: string; target: { viewRowIndex: number; colIndex: number; result: MatchResult } }
  | { type: 'cancelSearch'; searchId: string }
  | { type: 'reopenWithEncoding' }
  | { type: 'sortView'; keys: SortKeyMessage[] }
  | { type: 'filterView'; filters: ColumnFilterMessage[] }
  | { type: 'clearViewTransforms' }
  | { type: 'previewDelimiter'; delimiter: string }
  | { type: 'previewInjectionProtection' }
  | { type: 'applyInjectionProtection'; changes: InjectionPreviewChange[] };
