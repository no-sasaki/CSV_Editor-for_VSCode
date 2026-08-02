import { describe, it, expect } from 'vitest';
import { Table } from '../../../src/model/Table';
import { parseCsv } from '../../../src/csv/parser';
import { editCells } from '../../../src/model/operations/editCells';

describe('Operation: editCells', () => {
  it('CSV-EDIT-003: 既存セルの値を置き換える TextEdit を生成する', () => {
    const text = 'A,B,C\n1,2,3\n';
    const table = new Table(parseCsv(text));
    
    const edits = editCells(table, [{ viewRowIndex: 1, colIndex: 1, newValue: '999' }]);
    
    expect(edits.length).toBe(1);
    expect(edits[0].newText).toBe('999');
    expect(edits[0].startOffset).toBe(text.indexOf('2'));
    expect(edits[0].endOffset).toBe(text.indexOf('2') + 1);
  });

  it('limitations.md L-5: 未編集セルは原文維持、編集セルのみ保存規則（ここでは元の引用符維持）を適用する', () => {
    const text = 'A,"B",C\n1," 2 ",3\n';
    const table = new Table(parseCsv(text));
    
    // 引数に preserve を指定しているため、元の quoted 状態が引き継がれる
    const edits = editCells(table, [{ viewRowIndex: 1, colIndex: 1, newValue: ' 99 ' }]);
    
    expect(edits.length).toBe(1);
    expect(edits[0].newText).toBe('" 99 "');
    expect(edits[0].startOffset).toBe(text.indexOf('" 2 "'));
    expect(edits[0].endOffset).toBe(text.indexOf('" 2 "') + 5);
  });

  it('CSV-FMT-050: 存在しない列への編集は区切り文字を補完して追記する', () => {
    const text = 'A,B\n1\n'; // 2行目は1列しかない
    const table = new Table(parseCsv(text));
    
    const edits = editCells(table, [{ viewRowIndex: 1, colIndex: 2, newValue: '3' }]);
    
    expect(edits.length).toBe(1);
    // colIndex 2 = 3番目のセル。既存は1つ(index 0)。なのでカンマが2つ必要。
    expect(edits[0].newText).toBe(',,3');
    const insertPos = text.indexOf('1') + 1; // '1' の次、改行の前
    expect(edits[0].startOffset).toBe(insertPos);
    expect(edits[0].endOffset).toBe(insertPos);
  });
});
