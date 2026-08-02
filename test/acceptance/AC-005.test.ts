import { describe, it, expect } from 'vitest';
import { Table } from '../../src/model/Table';
import { parseCsv } from '../../src/csv/parser';
import { executeSearchAllAsync } from '../../src/search/engine';
import { SearchScope } from '../../src/shared/protocol';

describe('Acceptance Test AC-005: 選択列内検索', () => {
  it('AC-005: 検索範囲を選択列に限定して検索する', async () => {
    const text = 'foo,bar,baz\napple,apple,orange\n';
    const table = new Table(parseCsv(text));
    
    // 操作：列1を選択範囲として検索
    const scope: SearchScope = { type: 'col', indices: [1] };
    const res = await executeSearchAllAsync(table, scope, {
      query: 'apple',
      isRegex: false,
      matchCase: false,
      matchCell: false
    });
    
    // 結果：列1のappleのみが検索結果に含まれ、列0のappleは含まれない
    expect(res.matches.length).toBe(1);
    expect(res.matches[0].viewRowIndex).toBe(1);
    expect(res.matches[0].colIndex).toBe(1);
  });
});
