import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../csv/offsets';
import { serializeCell, serializeRow } from '../../csv/serializer';

export interface PasteParams {
  startViewRowIndex: number;
  startColIndex: number;
  /** TSV (タブ区切り) 文字列としてパースされた行×列のデータ */
  pasteData: string[][];
  /** 列数拡張を許可するかどうか（初期設定は要件により異なるが、クリップボード貼り付けでは拡張する） */
  expandRowsAndCols?: boolean;
}

export const paste: Operation<PasteParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const { startViewRowIndex, startColIndex, pasteData, expandRowsAndCols = true } = params;
  const dialect = table.dialect;

  if (pasteData.length === 0) return edits;

  let maxRowAppended = table.rowCount - 1;

  for (let r = 0; r < pasteData.length; r++) {
    const rowData = pasteData[r];
    const viewRowIndex = startViewRowIndex + r;
    const row = table.getRow(viewRowIndex);

    if (row) {
      // 既存行への貼り付け
      for (let c = 0; c < rowData.length; c++) {
        const colIndex = startColIndex + c;
        const cell = table.getCell(viewRowIndex, colIndex);
        const newValue = rowData[c];

        if (cell) {
          const serialized = serializeCell(newValue, cell.quoted, dialect, 'preserve');
          edits.push({
            startOffset: getAbsoluteCellStart(row, cell),
            endOffset: getAbsoluteCellEnd(row, cell),
            newText: serialized,
          });
        } else if (expandRowsAndCols) {
          // 列の拡張
          const missingCols = colIndex - row.cells.length + 1;
          let textToAppend = '';
          for (let i = 0; i < missingCols - 1; i++) {
            textToAppend += dialect.delimiter;
          }
          textToAppend += dialect.delimiter + serializeCell(newValue, false, dialect, 'preserve');
          
          const insertPos = row.end - row.lineEnding.length;
          edits.push({
            startOffset: insertPos,
            endOffset: insertPos,
            newText: textToAppend,
          });
        }
      }
    } else if (expandRowsAndCols) {
      // 存在しない行（末尾）への行追加拡張
      const newCells = [];
      const endCol = startColIndex + rowData.length;
      
      // 先行する空の列を埋める
      for (let c = 0; c < startColIndex; c++) {
        newCells.push({ value: '', quoted: false });
      }
      // 貼り付けデータを詰める
      for (let c = 0; c < rowData.length; c++) {
        newCells.push({ value: rowData[c], quoted: false });
      }
      
      const newRowStr = serializeRow(newCells, dialect);
      
      const lastRow = table.getRow(maxRowAppended);
      let insertPos = 0;
      if (lastRow) {
        insertPos = lastRow.end;
        if (lastRow.lineEnding === '') {
          // 最終行が改行を持たない場合、改行を補ってから新しい行を足す
          edits.push({
            startOffset: insertPos,
            endOffset: insertPos,
            newText: dialect.lineEnding + newRowStr,
          });
        } else {
          edits.push({
            startOffset: insertPos,
            endOffset: insertPos,
            newText: newRowStr,
          });
        }
      } else {
        // 全くの空ファイルへの貼り付け
        edits.push({
          startOffset: 0,
          endOffset: 0,
          newText: newRowStr,
        });
      }
      maxRowAppended++;
    }
  }

  return edits;
};
