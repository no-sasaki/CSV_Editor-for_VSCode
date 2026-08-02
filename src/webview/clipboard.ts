import { CellRange, normalizeRange } from './grid/selection';

/** TSV の末尾改行だけを取り除き、表形式の値へ変換する。 */
export function parseTsv(text: string): string[][] {
  const rows = text.split(/\r\n|\n|\r/);
  if (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  return rows.map((row) => row.split('\t'));
}

/** 単一値だけは選択矩形へ展開する（M7-b で決まった規則）。 */
export function expandSingleValueForSelection(pasteData: string[][], range: CellRange | undefined): string[][] {
  if (!range || pasteData.length !== 1 || pasteData[0]?.length !== 1) return pasteData;
  const normalized = normalizeRange(range);
  const rowCount = normalized.endRow - normalized.startRow + 1;
  const columnCount = normalized.endCol - normalized.startCol + 1;
  if (rowCount === 1 && columnCount === 1) return pasteData;
  return Array.from({ length: rowCount }, () => Array.from({ length: columnCount }, () => pasteData[0][0]));
}
