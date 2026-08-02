import { describe, it, expect } from 'vitest';
import { matchCellsBatch, CellInput } from '../../../src/search/matcher';

describe('Search Matcher', () => {
  const cells: CellInput[] = [
    { viewRowIndex: 0, colIndex: 0, value: 'Apple' },
    { viewRowIndex: 0, colIndex: 1, value: 'banana' },
    { viewRowIndex: 1, colIndex: 0, value: 'apple pie' },
    { viewRowIndex: 1, colIndex: 1, value: 'APPLE' },
    { viewRowIndex: 2, colIndex: 0, value: 'aaaaaaaaaaaaaaaaaaaaaaaaa!' },
  ];

  it('CSV-FIND-010: リテラル検索（全体一致なし・大文字小文字区別なし）', () => {
    const res = matchCellsBatch(cells, { query: 'apple', isRegex: false, matchCase: false, matchCell: false });
    expect(res.error).toBeUndefined();
    expect(res.matches.length).toBe(3);
    
    // Apple
    expect(res.matches[0].viewRowIndex).toBe(0);
    expect(res.matches[0].colIndex).toBe(0);
    expect(res.matches[0].results[0].matchLength).toBe(5);
    
    // apple pie
    expect(res.matches[1].viewRowIndex).toBe(1);
    expect(res.matches[1].results[0].matchIndex).toBe(0);
    
    // APPLE
    expect(res.matches[2].viewRowIndex).toBe(1);
    expect(res.matches[2].colIndex).toBe(1);
  });

  it('CSV-FIND-005: リテラル検索（大文字小文字区別あり）', () => {
    const res = matchCellsBatch(cells, { query: 'apple', isRegex: false, matchCase: true, matchCell: false });
    expect(res.error).toBeUndefined();
    expect(res.matches.length).toBe(1);
    expect(res.matches[0].viewRowIndex).toBe(1);
    expect(res.matches[0].colIndex).toBe(0);
  });

  it('CSV-FIND-006: リテラル検索（セル全体一致）', () => {
    const res = matchCellsBatch(cells, { query: 'apple', isRegex: false, matchCase: false, matchCell: true });
    expect(res.matches.length).toBe(2); // Apple, APPLE
    expect(res.matches[0].viewRowIndex).toBe(0);
    expect(res.matches[1].viewRowIndex).toBe(1);
  });

  it('CSV-FIND-007: 正規表現検索', () => {
    const res = matchCellsBatch(cells, { query: '^a.*e$', isRegex: true, matchCase: false, matchCell: false });
    expect(res.matches.length).toBe(3); // Apple, apple pie, APPLE
  });

  it('CSV-REPLACE-004: 正規表現キャプチャグループの保持', () => {
    const c: CellInput[] = [{ viewRowIndex: 0, colIndex: 0, value: '2026-08-02' }];
    const res = matchCellsBatch(c, { query: '(\\d{4})-(\\d{2})-(\\d{2})', isRegex: true, matchCase: false, matchCell: false });
    expect(res.matches.length).toBe(1);
    expect(res.matches[0].results[0].matches).toEqual(['2026-08-02', '2026', '08', '02']);
  });

  it('CSV-REPLACE-008: 正規表現のタイムアウト（破滅的バックトラック）', () => {
    const res = matchCellsBatch(cells, { query: '(a+)+$', isRegex: true, matchCase: false, matchCell: false });
    expect(res.error).toMatch(/timed out/);
    expect(res.matches.length).toBe(0);
  });
});
