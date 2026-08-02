import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';
import { serializeCell } from '../../csv/serializer';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../csv/offsets';

export interface EditCellParams {
  viewRowIndex: number;
  colIndex: number;
  newValue: string;
}

export const editCells: Operation<EditCellParams[]> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const dialect = table.dialect;

  for (const param of params) {
    const row = table.getRow(param.viewRowIndex);
    if (!row) {
      continue; // 行が存在しない場合は無視（必要なら行追加を実装する）
    }

    const cell = table.getCell(param.viewRowIndex, param.colIndex);
    if (cell) {
      // 既存セルの書き換え
      // limitation L-5: 未編集セルは原文維持、編集したセルのみ引用方式を適用 (ここでは preserve = quoted)
      const serialized = serializeCell(param.newValue, cell.quoted, dialect, 'preserve');
      edits.push({
        startOffset: getAbsoluteCellStart(row, cell),
        endOffset: getAbsoluteCellEnd(row, cell),
        newText: serialized,
      });
    } else {
      // 既存行への列追加 (CSV-FMT-050)
      const missingCols = param.colIndex - row.cells.length + 1;
      let textToAppend = '';
      for (let i = 0; i < missingCols - 1; i++) {
        textToAppend += dialect.delimiter;
      }
      textToAppend += dialect.delimiter + serializeCell(param.newValue, false, dialect, 'preserve');

      const insertPos = row.end - row.lineEnding.length;
      edits.push({
        startOffset: insertPos,
        endOffset: insertPos,
        newText: textToAppend,
      });
    }
  }

  return edits;
};
