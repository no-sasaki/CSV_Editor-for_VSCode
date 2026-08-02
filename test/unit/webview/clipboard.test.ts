import { describe, expect, it } from 'vitest';
import { expandSingleValueForSelection, parseTsv } from '../../../src/webview/clipboard';

describe('Webview クリップボード変換', () => {
  it('CSV-CLIP-009: TSV を二次元データとして変換する', () => {
    expect(parseTsv('A\tB\nC\tD\n')).toEqual([['A', 'B'], ['C', 'D']]);
  });

  it('CSV-CLIP-005: 単一値を選択範囲の全セルへ展開する', () => {
    const result = expandSingleValueForSelection([['x']], { startRow: 4, startCol: 2, endRow: 2, endCol: 4 });
    expect(result).toEqual([['x', 'x', 'x'], ['x', 'x', 'x'], ['x', 'x', 'x']]);
  });

  it('CSV-CLIP-010: 二次元データは単一セルを左上としてそのまま保持する', () => {
    expect(expandSingleValueForSelection([['A', 'B'], ['C', 'D']], { startRow: 3, startCol: 1, endRow: 3, endCol: 1 }))
      .toEqual([['A', 'B'], ['C', 'D']]);
  });
});
