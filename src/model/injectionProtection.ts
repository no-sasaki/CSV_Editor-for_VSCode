import { serializeCell } from '../csv/serializer';
import { getAbsoluteCellEnd, getAbsoluteCellStart } from '../csv/offsets';
import { PureTextEdit } from './operations/types';
import { Table } from './Table';

export interface InjectionChange {
  viewRowIndex: number;
  columnIndex: number;
  before: string;
  after: string;
}

export function protectSpreadsheetValue(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

/** CSV-SEC-001: 明示的に有効化したときだけ、変更候補を計算する。 */
export function createInjectionPreview(table: Table): InjectionChange[] {
  const changes: InjectionChange[] = [];
  for (let viewRowIndex = 0; viewRowIndex < table.rowCount; viewRowIndex++) {
    const row = table.getRow(viewRowIndex);
    if (!row) continue;
    for (let columnIndex = 0; columnIndex < row.cells.length; columnIndex++) {
      const before = row.cells[columnIndex].value;
      const after = protectSpreadsheetValue(before);
      if (before !== after) changes.push({ viewRowIndex, columnIndex, before, after });
    }
  }
  return changes;
}

/** プレビューで利用者が確認した候補だけを、1回の WorkspaceEdit 用に変換する。 */
export function createInjectionEdits(table: Table, changes: readonly InjectionChange[]): PureTextEdit[] {
  return changes.flatMap((change) => {
    const row = table.getRow(change.viewRowIndex);
    const cell = row?.cells[change.columnIndex];
    if (!row || !cell) return [];
    return [{
      startOffset: getAbsoluteCellStart(row, cell),
      endOffset: getAbsoluteCellEnd(row, cell),
      newText: serializeCell(change.after, cell.quoted, table.dialect, 'preserve'),
    }];
  });
}
