import { describe, expect, it } from 'vitest';
import { parseTsv, preparePasteForSelection, resolvePasteTarget } from '../../../src/webview/clipboard';

describe('Webview クリップボード変換', () => {
  it('CSV-CLIP-009: TSV を二次元データとして変換する', () => {
    expect(parseTsv('A\tB\nC\tD\n')).toEqual([['A', 'B'], ['C', 'D']]);
  });

  it('CSV-CLIP-005: 単一値を選択範囲の全セルへ展開する', () => {
    const result = preparePasteForSelection([['x']], { startRow: 4, startCol: 2, endRow: 2, endCol: 4 });
    expect(result).toEqual({ kind: 'ready', pasteData: [['x', 'x', 'x'], ['x', 'x', 'x'], ['x', 'x', 'x']] });
  });

  it('CSV-CLIP-010: 二次元データは単一セルを左上としてそのまま保持する', () => {
    expect(preparePasteForSelection([['A', 'B'], ['C', 'D']], { startRow: 3, startCol: 1, endRow: 3, endCol: 1 }))
      .toEqual({ kind: 'ready', pasteData: [['A', 'B'], ['C', 'D']] });
  });

  it('CSV-CLIP-012: 2×2 の値を 4×6 の選択範囲へ縦2回・横3回敷き詰める', () => {
    expect(preparePasteForSelection([['A', 'B'], ['C', 'D']], { startRow: 0, startCol: 0, endRow: 3, endCol: 5 }))
      .toEqual({ kind: 'ready', pasteData: [
        ['A', 'B', 'A', 'B', 'A', 'B'],
        ['C', 'D', 'C', 'D', 'C', 'D'],
        ['A', 'B', 'A', 'B', 'A', 'B'],
        ['C', 'D', 'C', 'D', 'C', 'D'],
      ] });
  });

  it('CSV-CLIP-011-4: 2×2 を 3×3 の選択範囲へは展開せず貼り付けを中止する', () => {
    expect(preparePasteForSelection([['A', 'B'], ['C', 'D']], { startRow: 0, startCol: 0, endRow: 2, endCol: 2 }))
      .toEqual({ kind: 'rejected', reason: 'sizeMismatch' });
  });

  it('CSV-CLIP-010: 範囲選択時の貼り付け起点はフォーカス位置でなく正規化済み左上にする', () => {
    const range = { startRow: 4, startCol: 5, endRow: 2, endCol: 3 };
    expect(resolvePasteTarget(range, 4, 5)).toEqual({ row: 2, col: 3 });
    expect(resolvePasteTarget(range, 2, 3)).toEqual({ row: 2, col: 3 });
  });
});
