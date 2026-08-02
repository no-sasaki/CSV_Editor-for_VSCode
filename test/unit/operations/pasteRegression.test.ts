import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../../src/csv/parser';
import { Table } from '../../../src/model/Table';
import { paste } from '../../../src/model/operations/paste';
import { PureTextEdit } from '../../../src/model/operations/types';
import { preparePasteForSelection, resolvePasteTarget } from '../../../src/webview/clipboard';

/** 元テキスト基準の PureTextEdit を後方から適用し、実際の保存結果を検証する。 */
function applyEdits(text: string, edits: PureTextEdit[]): string {
  return [...edits]
    .sort((left, right) => right.startOffset - left.startOffset)
    .reduce((result, edit) => result.slice(0, edit.startOffset) + edit.newText + result.slice(edit.endOffset), text);
}

describe('Operation: paste の境界回帰', () => {
  it('CSV-CLIP-013: 最終行から縦3×横1を貼り付けても先頭行を変えず末尾へ追加する', () => {
    const text = 'first\nlast\n';
    const edits = paste(new Table(parseCsv(text)), {
      startViewRowIndex: 1,
      startColIndex: 0,
      pasteData: [['one'], ['two'], ['three']],
    });

    const result = applyEdits(text, edits);
    expect(result).toBe('first\none\ntwo\nthree\n');
    expect(result.startsWith('first\n')).toBe(true);
  });

  it('CSV-CLIP-004: 最終列から横1×3を貼り付けても区切りを壊さず列を追加する', () => {
    const text = 'left,right\n';
    const edits = paste(new Table(parseCsv(text)), {
      startViewRowIndex: 0,
      startColIndex: 1,
      pasteData: [['one', 'two', 'three']],
    });

    const result = applyEdits(text, edits);
    expect(result).toBe('left,one,two,three\n');
    expect(parseCsv(result).rows[0]?.cells.map((cell) => cell.value)).toEqual(['left', 'one', 'two', 'three']);
  });

  it('CSV-CLIP-012: 2×2 を 4×6 へ敷き詰めた PureTextEdit を適用すると繰り返しパターンになる', () => {
    const text = '1,2,3,4,5,6\n7,8,9,10,11,12\n13,14,15,16,17,18\n19,20,21,22,23,24\n';
    const prepared = preparePasteForSelection([['A', 'B'], ['C', 'D']], { startRow: 0, startCol: 0, endRow: 3, endCol: 5 });
    expect(prepared.kind).toBe('ready');
    if (prepared.kind !== 'ready') return;

    const result = applyEdits(text, paste(new Table(parseCsv(text)), {
      startViewRowIndex: 0,
      startColIndex: 0,
      pasteData: prepared.pasteData,
    }));

    expect(result).toBe('A,B,A,B,A,B\nC,D,C,D,C,D\nA,B,A,B,A,B\nC,D,C,D,C,D\n');
  });

  it('CSV-CLIP-011-4: 2×2 を 3×3 へ敷き詰められない場合は Edit 0件で本文を変えない', () => {
    const text = '1,2,3\n4,5,6\n7,8,9\n';
    const prepared = preparePasteForSelection([['A', 'B'], ['C', 'D']], { startRow: 0, startCol: 0, endRow: 2, endCol: 2 });
    const edits = prepared.kind === 'ready'
      ? paste(new Table(parseCsv(text)), { startViewRowIndex: 0, startColIndex: 0, pasteData: prepared.pasteData })
      : [];

    expect(edits).toHaveLength(0);
    expect(applyEdits(text, edits)).toBe(text);
  });

  it('CSV-CLIP-010: 範囲選択の左上を使うため focus が違っても同じセルから貼り付ける', () => {
    const text = 'a,b,c\nd,e,f\ng,h,i\n';
    const range = { startRow: 2, startCol: 2, endRow: 1, endCol: 1 };
    const targetAtBottomRightFocus = resolvePasteTarget(range, 2, 2);
    const targetAtTopLeftFocus = resolvePasteTarget(range, 1, 1);
    expect(targetAtBottomRightFocus).toEqual(targetAtTopLeftFocus);

    const result = applyEdits(text, paste(new Table(parseCsv(text)), {
      startViewRowIndex: targetAtBottomRightFocus.row,
      startColIndex: targetAtBottomRightFocus.col,
      pasteData: [['X', 'Y'], ['X', 'Y']],
    }));
    expect(result).toBe('a,b,c\nd,X,Y\ng,X,Y\n');
  });
});
