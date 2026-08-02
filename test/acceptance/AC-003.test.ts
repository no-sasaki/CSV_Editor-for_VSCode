import { describe, it, expect } from 'vitest';
import { Table } from '../../src/model/Table';
import { parseCsv } from '../../src/csv/parser';
import { insertRows } from '../../src/model/operations/insertRows';

describe('Acceptance Test AC-003: 複数行挿入', () => {
  it('AC-003: 3行を選択している状態で行を挿入すると、3行分の空行が追加されること', () => {
    const text = 'A,B\nC,D\nE,F\n';
    const table = new Table(parseCsv(text));
    
    // 前提: 3行を選択している（UIから count=3 として渡される想定）
    const edits = insertRows(table, { viewRowIndex: 1, position: 'above', count: 3 });
    
    expect(edits.length).toBe(1);
    
    // 結果: 3行分の空行 (,\n,\n,\n) が追加される
    const newText = edits[0].newText;
    const insertedRows = newText.match(/\n/g)?.length || 0;
    
    expect(insertedRows).toBe(3);
    expect(newText).toBe(',\n,\n,\n');
  });
});
