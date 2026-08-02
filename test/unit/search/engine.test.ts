import { describe, it, expect } from 'vitest';
import { Table } from '../../../src/model/Table';
import { parseCsv } from '../../../src/csv/parser';
import { executeSearchAllAsync, getReplacePreviewAsync, generateReplaceAllEditsAsync, generateReplaceOneEdit } from '../../../src/search/engine';

describe('Search Engine', () => {
  const text = 'A,B,C\nApple,banana,2026-08-02\napple pie,APPLE,foo\n';
  const table = new Table(parseCsv(text));

  it('CSV-FIND-010: 全体検索', async () => {
    const res = await executeSearchAllAsync(table, { type: 'all' }, { query: 'apple', isRegex: false, matchCase: false, matchCell: false });
    expect(res.matches.length).toBe(3); // Apple, apple pie, APPLE
  });

  it('CSV-FIND-013: 選択列検索', async () => {
    const res = await executeSearchAllAsync(table, { type: 'col', indices: [1] }, { query: 'a', isRegex: false, matchCase: false, matchCell: false });
    expect(res.matches.length).toBe(2); // banana, APPLE (Appleはcol=0なのでマッチしない)
    expect(res.matches[0].colIndex).toBe(1);
    expect(res.matches[1].colIndex).toBe(1);
  });

  it('CSV-REPLACE-005: 置換前プレビュー', async () => {
    const res = await getReplacePreviewAsync(table, { type: 'all' }, { query: '(\\d{4})-(\\d{2})-(\\d{2})', isRegex: true, matchCase: false, matchCell: false }, '$1/$2/$3');
    expect(res.totalCount).toBe(1);
    expect(res.previews.length).toBe(1);
    expect(res.previews[0].before).toBe('2026-08-02');
    expect(res.previews[0].after).toBe('2026/08/02');
  });

  it('CSV-REPLACE-002: すべて置換', async () => {
    const res = await generateReplaceAllEditsAsync(table, { type: 'all' }, { query: 'apple', isRegex: false, matchCase: false, matchCell: false }, 'Orange');
    expect(res.edits.length).toBe(3);
    // Apple -> Orange
    expect(res.edits[0].newText).toBe('Orange');
    // apple pie -> Orange pie
    expect(res.edits[1].newText).toBe('Orange pie');
    // APPLE -> Orange
    expect(res.edits[2].newText).toBe('Orange');
  });

  it('CSV-REPLACE-001: 現在の一致文字列だけを置換し、同じセル内の他の一致は残す', async () => {
    const singleText = 'A,B\nx,apple apple\n';
    const singleTable = new Table(parseCsv(singleText));
    const searchResult = await executeSearchAllAsync(singleTable, { type: 'all' }, { query: 'apple', isRegex: false, matchCase: false, matchCell: false });
    const target = searchResult.matches[0];
    const res = generateReplaceOneEdit(singleTable, {
      viewRowIndex: target.viewRowIndex,
      colIndex: target.colIndex,
      result: target.results[1]
    }, { query: 'apple', isRegex: false, matchCase: false, matchCell: false }, 'orange');

    expect(res.error).toBeUndefined();
    expect(res.edit).toBeDefined();
    const edit = res.edit!;
    const resultText = singleText.slice(0, edit.startOffset) + edit.newText + singleText.slice(edit.endOffset);
    expect(resultText).toBe('A,B\nx,apple orange\n');
  });

  it('CSV-REPLACE-004: 正規表現キャプチャグループ置換 ($& 使用)', async () => {
    const res = await generateReplaceAllEditsAsync(table, { type: 'all' }, { query: 'banana', isRegex: true, matchCase: false, matchCell: false }, '[ $& ]');
    expect(res.edits.length).toBe(1);
    expect(res.edits[0].newText).toBe('[ banana ]');
  });

  it('Search cancellation works', async () => {
    const { CancellationToken } = await import('../../../src/search/engine');
    const token = new CancellationToken();
    token.cancel(); // immediately cancel
    const res = await executeSearchAllAsync(table, { type: 'all' }, { query: 'apple', isRegex: false, matchCase: false, matchCell: false }, token);
    expect(res.matches.length).toBe(0);
  });
});
