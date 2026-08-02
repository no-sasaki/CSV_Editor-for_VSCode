import { describe, it, expect } from 'vitest';
import { Table } from '../../../src/model/Table';
import { parseCsv } from '../../../src/csv/parser';
import { deleteRows } from '../../../src/model/operations/deleteRows';
import { insertRows } from '../../../src/model/operations/insertRows';
import { deleteCols } from '../../../src/model/operations/deleteCols';
import { paste } from '../../../src/model/operations/paste';
import { insertCols } from '../../../src/model/operations/insertCols';

describe('Operations', () => {
  it('deleteRows: 指定行全体を削除する Edit を生成する', () => {
    const text = 'A,B\nC,D\nE,F\n';
    const table = new Table(parseCsv(text));
    const edits = deleteRows(table, { viewRowIndices: [1] });
    
    expect(edits.length).toBe(1);
    expect(edits[0].newText).toBe('');
    expect(edits[0].startOffset).toBe(text.indexOf('C'));
    expect(edits[0].endOffset).toBe(text.indexOf('E,F'));
  });

  it('insertRows: 指定行の前後に空行を追加する', () => {
    const text = 'A,B\nC,D\n';
    const table = new Table(parseCsv(text));
    const edits = insertRows(table, { viewRowIndex: 1, position: 'above', count: 2 });
    
    expect(edits.length).toBe(1);
    expect(edits[0].startOffset).toBe(text.indexOf('C'));
    expect(edits[0].endOffset).toBe(text.indexOf('C'));
    expect(edits[0].newText).toBe(',\n,\n');
  });

  it('deleteCols: 全行の指定列を削除する', () => {
    const text = 'A,B,C\n1,2,3\n';
    const table = new Table(parseCsv(text));
    const edits = deleteCols(table, { colIndices: [1] });
    
    // 各行に1つずつ Edit ができる
    expect(edits.length).toBe(2);
    // B の前のカンマごと消すか、後ろを消すかの確認
    expect(edits[0].newText).toBe('');
    // 削除開始は A の後
    expect(text.substring(edits[0].startOffset, edits[0].endOffset)).toBe(',B');
  });

  it('insertCols: 全行にカンマを追加する', () => {
    const text = 'A,C\n1,3\n';
    const table = new Table(parseCsv(text));
    const edits = insertCols(table, { colIndex: 1, position: 'left', count: 1 });
    
    expect(edits.length).toBe(2);
    expect(edits[0].newText).toBe(',');
    expect(edits[0].startOffset).toBe(text.indexOf('C'));
  });

  it('paste: 値の上書きと列の拡張が行える', () => {
    const text = 'A,B\n1,2\n';
    const table = new Table(parseCsv(text));
    const edits = paste(table, {
      startViewRowIndex: 1,
      startColIndex: 1,
      pasteData: [['99', '100']],
      expandRowsAndCols: true
    });
    
    // 既存セルの上書き(2) と、新しいセルの追加(,100)
    expect(edits.length).toBe(2);
    expect(edits[0].newText).toBe('99');
    expect(text.substring(edits[0].startOffset, edits[0].endOffset)).toBe('2');
    
    expect(edits[1].newText).toBe(',100');
    expect(edits[1].startOffset).toBe(text.indexOf('\n', text.indexOf('2')));
  });
});
