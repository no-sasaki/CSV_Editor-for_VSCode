import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';
import { serializeRow } from '../../csv/serializer';

export interface InsertRowsParams {
  /** 挿入基準となる行の表示インデックス */
  viewRowIndex: number;
  /** 'above' (上) または 'below' (下) */
  position: 'above' | 'below';
  /** 挿入する行数 */
  count: number;
}

export const insertRows: Operation<InsertRowsParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const { viewRowIndex, position, count } = params;

  if (count <= 0) return edits;

  const row = table.getRow(viewRowIndex);
  let insertOffset = 0;
  let colsToInsert = table.columnCount;
  if (colsToInsert === 0) colsToInsert = 1; // 最小1列

  if (!row) {
    // テーブルが空の場合
    if (table.rowCount === 0) {
      insertOffset = 0;
    } else {
      return edits;
    }
  } else {
    insertOffset = position === 'above' ? row.start : row.end;
  }

  const emptyCells = Array(colsToInsert).fill({ value: '', quoted: false });
  const emptyRowText = serializeRow(emptyCells, table.dialect);
  const newText = emptyRowText.repeat(count);

  edits.push({
    startOffset: insertOffset,
    endOffset: insertOffset,
    newText,
  });

  return edits;
};
