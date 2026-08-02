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
    
    // 結果: B,C,D が挿入されるテキストが含まれていること
    const insertEdit = edits.find(e => e.startOffset === 0 && e.endOffset === 0);
    expect(insertEdit).toBeDefined();
    
    // B,C,D と末尾の区切り文字が含まれるので "B,C,D," となる
    expect(insertEdit?.newText).toBe('B,C,D,');
    
    // 削除Editとして、各元の位置が空文字で置換されていること
    const deleteEdits = edits.filter(e => e.newText === '');
    expect(deleteEdits.length).toBe(2); // 2行 x (隣接3列がマージされて1つの削除になる)
  });
});
