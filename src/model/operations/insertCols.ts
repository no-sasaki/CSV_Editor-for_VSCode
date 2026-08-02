import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../csv/offsets';

export interface InsertColsParams {
  colIndex: number;
  position: 'left' | 'right';
  count: number;
}

export const insertCols: Operation<InsertColsParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const { colIndex, position, count } = params;

  if (count <= 0) return edits;

  const delimiter = table.dialect.delimiter;
  const insertString = delimiter.repeat(count);

  for (let viewRowIndex = 0; viewRowIndex < table.rowCount; viewRowIndex++) {
    const row = table.getRow(viewRowIndex);
    if (!row) continue;

    let insertOffset = 0;

    if (row.cells.length === 0) {
      insertOffset = row.start;
      edits.push({
        startOffset: insertOffset,
        endOffset: insertOffset,
        newText: insertString,
      });
    } else if (colIndex >= row.cells.length) {
      // 存在しない列への挿入
      const missing = colIndex - row.cells.length;
      const padding = delimiter.repeat(missing);
      insertOffset = row.end - row.lineEnding.length;
      edits.push({
        startOffset: insertOffset,
        endOffset: insertOffset,
        // 右側挿入なら missing 分に加えてさらに count 分追加
        newText: padding + delimiter + insertString,
      });
    } else {
      const cell = row.cells[colIndex];
      if (position === 'left') {
        insertOffset = getAbsoluteCellStart(row, cell);
        edits.push({
          startOffset: insertOffset,
          endOffset: insertOffset,
          newText: insertString,
        });
      } else {
        insertOffset = getAbsoluteCellEnd(row, cell);
        edits.push({
          startOffset: insertOffset,
          endOffset: insertOffset,
          newText: insertString,
        });
      }
    }
  }

  return edits;
};
