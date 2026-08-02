import { describe, it, expect } from 'vitest';
import { Table } from '../../src/model/Table';
import { parseCsv } from '../../src/csv/parser';
import { moveCols } from '../../src/model/operations/moveCols';

describe('Acceptance Test AC-004: 複数列移動', () => {
  it('AC-004: 隣接する3列を選択して移動すると、内部順序を維持したまま指定位置へ移動する', () => {
    const text = 'A,B,C,D,E\n1,2,3,4,5\n';
    const table = new Table(parseCsv(text));
    
    const getOriginalText = (start: number, end: number) => text.substring(start, end);
    
    // 前提: B,C,D (index 1, 2, 3) の3列を選択している
    // 操作: A (index 0) の前 (targetColIndex = 0) へ移動する
    const edits = moveCols(table, { colIndices: [1, 2, 3], targetColIndex: 0 }, getOriginalText);
    
    expect(edits.length).toBeGreaterThan(0);
    
    // Edit を適用して結果を確認する
    let resultText = text;
    // 降順にソートして適用 (後ろから適用すればオフセットがずれない)
    const sortedEdits = [...edits].sort((a, b) => b.startOffset - a.startOffset);
    for (const edit of sortedEdits) {
      resultText = resultText.substring(0, edit.startOffset) + edit.newText + resultText.substring(edit.endOffset);
    }
    
    // 結果: B,C,D が A の前に移動して "B,C,D,A,E" になること
    expect(resultText).toBe('B,C,D,A,E\n2,3,4,1,5\n');
  });
});
