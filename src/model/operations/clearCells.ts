import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../csv/offsets';
import { serializeCell } from '../../csv/serializer';

export interface ClearCellsParams {
  cells: { viewRowIndex: number; colIndex: number }[];
}

export const clearCells: Operation<ClearCellsParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const dialect = table.dialect;

  for (const { viewRowIndex, colIndex } of params) {
    const row = table.getRow(viewRowIndex);
    if (!row) continue;

    const cell = table.getCell(viewRowIndex, colIndex);
    if (cell) {
      // 既存セルのクリア
      // 未編集セルの状態を維持する原則 (preserve) だが、
      // 空文字にするため引用符を維持しても `""` となる（空列の場合は引用符なしが自然かもだが、
      // 厳密には元のセルが quoted だったなら `""` になる。ここでは preserve で serialize する）
      const newText = serializeCell('', cell.quoted, dialect, 'preserve');
      edits.push({
        startOffset: getAbsoluteCellStart(row, cell),
        endOffset: getAbsoluteCellEnd(row, cell),
        newText,
      });
    }
  }

  return edits;
};
