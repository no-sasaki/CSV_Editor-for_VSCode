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

/**
 * 貼り付けで必要な TextEdit を作る。追加行・追加列は編集前の Table に反映されないため、
 * ループ中の追加状態はこの関数内で集約してから1つの Edit として出力する。
 */
export const paste: Operation<PasteParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  const { startViewRowIndex, startColIndex, pasteData, expandRowsAndCols = true } = params;
  const dialect = table.dialect;

  if (pasteData.length === 0) return edits;

  const appendedRows: string[] = [];

  for (let rowOffset = 0; rowOffset < pasteData.length; rowOffset++) {
    const rowData = pasteData[rowOffset] ?? [];
    const viewRowIndex = startViewRowIndex + rowOffset;
    const row = table.getRow(viewRowIndex);

    if (!row) {
      if (!expandRowsAndCols) continue;

      const newCells = [
        ...Array.from({ length: startColIndex }, () => ({ value: '', quoted: false })),
        ...rowData.map((value) => ({ value, quoted: false })),
      ];
      appendedRows.push(serializeRow(newCells, dialect));
      continue;
    }

    const existingColumnCount = row.cells.length;
    const replacementCount = Math.max(0, Math.min(rowData.length, existingColumnCount - startColIndex));

    for (let columnOffset = 0; columnOffset < replacementCount; columnOffset++) {
      const colIndex = startColIndex + columnOffset;
      const cell = row.cells[colIndex];
      if (!cell) continue;

      edits.push({
        startOffset: getAbsoluteCellStart(row, cell),
        endOffset: getAbsoluteCellEnd(row, cell),
        newText: serializeCell(rowData[columnOffset] ?? '', cell.quoted, dialect, 'preserve'),
      });
    }

    if (!expandRowsAndCols || rowData.length <= replacementCount) continue;

    const leadingBlankCount = Math.max(0, startColIndex - existingColumnCount);
    const appendedValues = [
      ...Array.from({ length: leadingBlankCount }, () => ''),
      ...rowData.slice(replacementCount),
    ];
    const insertPos = row.end - row.lineEnding.length;
    const appendedText = dialect.delimiter + appendedValues
      .map((value) => serializeCell(value, false, dialect, 'preserve'))
      .join(dialect.delimiter);

    // 同じ行末へ複数 Edit を出すと適用順により CSV の区切りが壊れるため、行ごとに集約する。
    edits.push({ startOffset: insertPos, endOffset: insertPos, newText: appendedText });
  }

  if (appendedRows.length === 0) return edits;

  // 追加行は表示順ではなく CSV 本文の末尾へ足す。Table は編集前の投影なので、追加済みの行を再照会しない。
  const lastSourceRow = table.getSourceRow(table.sourceRowCount - 1);
  const needsLeadingLineEnding = lastSourceRow !== undefined && lastSourceRow.lineEnding === '';
  edits.push({
    startOffset: lastSourceRow?.end ?? 0,
    endOffset: lastSourceRow?.end ?? 0,
    newText: (needsLeadingLineEnding ? dialect.lineEnding : '') + appendedRows.join(''),
  });

  return edits;
};
