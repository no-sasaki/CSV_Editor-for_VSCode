import { Table } from '../Table';
import { PureTextEdit, TextSourcingOperation } from './types';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../csv/offsets';

export interface MoveColsParams {
  colIndices: number[];
  targetColIndex: number;
}

export const moveCols: TextSourcingOperation<MoveColsParams> = (table, params, getOriginalText) => {
  const edits: PureTextEdit[] = [];
  const { targetColIndex } = params;
  const colIndices = Array.from(new Set(params.colIndices)).sort((a, b) => a - b);
  const delimiterLen = table.dialect.delimiter.length;
  const delimiter = table.dialect.delimiter;

  if (colIndices.length === 0) return edits;

  for (let viewRowIndex = 0; viewRowIndex < table.rowCount; viewRowIndex++) {
    const row = table.getRow(viewRowIndex);
    if (!row) continue;

    let cellsTextToInsert = '';
    let targetInsertOffset = 0;

    const rowDeletions: PureTextEdit[] = [];

    // 1. 移動対象の列の削除 Edit と、挿入するテキストの収集
    for (const colIndex of colIndices) {
      if (colIndex < 0 || colIndex >= row.cells.length) {
        cellsTextToInsert += delimiter; // 存在しない列の場合は空列を追加
        continue;
      }

      const cell = row.cells[colIndex];
      let startOffset = getAbsoluteCellStart(row, cell);
      let endOffset = getAbsoluteCellEnd(row, cell);

      cellsTextToInsert += getOriginalText(startOffset, endOffset) + delimiter;

      // 削除対象のオフセット計算
      if (colIndex > 0) {
        startOffset -= delimiterLen;
      } else if (colIndex === 0 && row.cells.length > 1) {
        endOffset += delimiterLen;
      }

      rowDeletions.push({
        startOffset,
        endOffset,
        newText: '',
      });
    }

    const mergedDeletions: PureTextEdit[] = [];

    // 削除範囲が隣接・重複する場合はマージする
    if (rowDeletions.length > 0) {
      rowDeletions.sort((a, b) => a.startOffset - b.startOffset);
      let current = rowDeletions[0];
      for (let i = 1; i < rowDeletions.length; i++) {
        const next = rowDeletions[i];
        if (current.endOffset >= next.startOffset) {
          current.endOffset = Math.max(current.endOffset, next.endOffset);
        } else {
          mergedDeletions.push(current);
          current = next;
        }
      }
      mergedDeletions.push(current);
      edits.push(...mergedDeletions);
    }

    // 末尾の余分なカンマを削除
    if (cellsTextToInsert.endsWith(delimiter)) {
      cellsTextToInsert = cellsTextToInsert.slice(0, -delimiterLen);
    }

    // 2. 挿入先への Edit を追加
    if (row.cells.length === 0) {
      targetInsertOffset = row.start;
    } else if (targetColIndex >= row.cells.length) {
      const missing = targetColIndex - row.cells.length;
      const padding = delimiter.repeat(missing);
      targetInsertOffset = row.end - row.lineEnding.length;
      cellsTextToInsert = padding + delimiter + cellsTextToInsert;
    } else {
      const targetCell = row.cells[targetColIndex];
      targetInsertOffset = getAbsoluteCellStart(row, targetCell);
      cellsTextToInsert = cellsTextToInsert + delimiter;
    }

    // targetInsertOffset がマージ済みの削除範囲の内側 (境界は除く) にある場合、
    // 削除範囲の開始位置にずらす (VS Code の WorkspaceEdit 重複エラー回避)
    for (const del of mergedDeletions) {
      if (targetInsertOffset > del.startOffset && targetInsertOffset < del.endOffset) {
        targetInsertOffset = del.startOffset;
      }
    }

    edits.push({
      startOffset: targetInsertOffset,
      endOffset: targetInsertOffset,
      newText: cellsTextToInsert,
    });
  }

  return edits;
};
