import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../csv/offsets';

export interface DeleteColsParams {
  colIndices: number[];
}

export const deleteCols: Operation<DeleteColsParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const delimiterLen = table.dialect.delimiter.length;
  const colIndices = Array.from(new Set(params.colIndices)).sort((a, b) => b - a);

  if (colIndices.length === 0) return edits;

  for (let viewRowIndex = 0; viewRowIndex < table.rowCount; viewRowIndex++) {
    const row = table.getRow(viewRowIndex);
    if (!row) continue;

    const rowDeletions: PureTextEdit[] = [];

    for (const colIndex of colIndices) {
      if (colIndex < 0 || colIndex >= row.cells.length) continue;

      const cell = row.cells[colIndex];
      let startOffset = getAbsoluteCellStart(row, cell);
      let endOffset = getAbsoluteCellEnd(row, cell);

      // 区切り文字の削除処理
      if (colIndex > 0) {
        // 直前のカンマを削除する
        startOffset -= delimiterLen;
      } else if (colIndex === 0 && row.cells.length > 1) {
        // 先頭列の場合は、直後のカンマを削除する
        endOffset += delimiterLen;
      }

      rowDeletions.push({
        startOffset,
        endOffset,
        newText: '',
      });
    }

    // 削除範囲が隣接・重複する場合はマージする (VS Code の WorkspaceEdit 重複エラー回避)
    if (rowDeletions.length > 0) {
      rowDeletions.sort((a, b) => a.startOffset - b.startOffset);
      let current = rowDeletions[0];
      for (let i = 1; i < rowDeletions.length; i++) {
        const next = rowDeletions[i];
        if (current.endOffset >= next.startOffset) {
          current.endOffset = Math.max(current.endOffset, next.endOffset);
        } else {
          edits.push(current);
          current = next;
        }
      }
      edits.push(current);
    }
  }

  return edits;
};
