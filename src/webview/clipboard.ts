import { CellRange, normalizeRange } from './grid/selection';

export type PastePreparation =
  | { kind: 'ready'; pasteData: string[][] }
  | { kind: 'rejected'; reason: 'sizeMismatch' };

/** TSV の末尾改行だけを取り除き、表形式の値へ変換する。 */
export function parseTsv(text: string): string[][] {
  const rows = text.split(/\r\n|\n|\r/);
  if (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  return rows.map((row) => row.split('\t'));
}

/** 選択範囲がある場合の貼り付け開始位置を、フォーカス位置ではなく正規化済み左上へ固定する。 */
export function resolvePasteTarget(range: CellRange | undefined, focusRow: number, focusCol: number): { row: number; col: number } {
  if (!range) return { row: focusRow, col: focusCol };
  const normalized = normalizeRange(range);
  return { row: normalized.startRow, col: normalized.startCol };
}

/**
 * 選択矩形への貼り付けデータを準備する。単一セル選択は展開、複数セル選択は
 * 割り切れる場合だけ敷き詰め、割り切れない場合は編集を作らずに呼び出し側へ理由を返す。
 */
export function preparePasteForSelection(pasteData: string[][], range: CellRange | undefined): PastePreparation {
  if (!range || pasteData.length === 0) return { kind: 'ready', pasteData };

  const normalized = normalizeRange(range);
  const targetRowCount = normalized.endRow - normalized.startRow + 1;
  const targetColumnCount = normalized.endCol - normalized.startCol + 1;
  if (targetRowCount === 1 && targetColumnCount === 1) return { kind: 'ready', pasteData };

  const sourceRowCount = pasteData.length;
  const sourceColumnCount = Math.max(...pasteData.map((row) => row.length));
  if (sourceColumnCount === 0 || targetRowCount % sourceRowCount !== 0 || targetColumnCount % sourceColumnCount !== 0) {
    return { kind: 'rejected', reason: 'sizeMismatch' };
  }

  return {
    kind: 'ready',
    pasteData: Array.from(
      { length: targetRowCount },
      (_, rowIndex) => Array.from(
        { length: targetColumnCount },
        (_, columnIndex) => pasteData[rowIndex % sourceRowCount]?.[columnIndex % sourceColumnCount] ?? '',
      ),
    ),
  };
}
