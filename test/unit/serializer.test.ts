import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';
import { serializeCell, serializeRow } from '../../src/csv/serializer';
import { FIXTURES } from '../fixtures';

describe('Serializer Tests', () => {
  it('無編集ならテキストが1文字も変わらない (ラウンドトリップテスト)', () => {
    for (const fix of FIXTURES) {
      // 構文エラー（未閉鎖引用符など）のない正常な CSV でラウンドトリップ完全一致を検証
      if (fix.text.length === 0 || fix.hasDiagnostic) continue;
      const parseResult = parseCsv(fix.text);

      const reconstructedRows = parseResult.rows.map((row) => {
        return serializeRow(row.cells, parseResult.dialect, row.lineEnding, 'preserve');
      });
      const reconstructedText = reconstructedRows.join('');

      expect(reconstructedText).toBe(fix.text);
    }
  });

  it('CSV-FMT-013: 保存時の引用方式 3 種 (as-needed / always / never) が正しく適用される', () => {
    const dialect = { delimiter: ',', quoteChar: '"', escapeChar: '"', lineEnding: '\n', hasHeader: false };

    // as-needed
    expect(serializeCell('hello', false, dialect, 'as-needed')).toBe('hello');
    expect(serializeCell('hello, world', false, dialect, 'as-needed')).toBe('"hello, world"');

    // always
    expect(serializeCell('hello', false, dialect, 'always')).toBe('"hello"');

    // never
    expect(serializeCell('hello', true, dialect, 'never')).toBe('hello');
  });

  it('未編集セルの引用の有無が維持される (preserve モード)', () => {
    const csvContent = 'a,"b",c\n';
    const result = parseCsv(csvContent);

    expect(result.rows[0].cells[0].quoted).toBe(false);
    expect(result.rows[0].cells[1].quoted).toBe(true);
    expect(result.rows[0].cells[2].quoted).toBe(false);

    const s0 = serializeCell(result.rows[0].cells[0].value, result.rows[0].cells[0].quoted, result.dialect, 'preserve');
    const s1 = serializeCell(result.rows[0].cells[1].value, result.rows[0].cells[1].quoted, result.dialect, 'preserve');
    const s2 = serializeCell(result.rows[0].cells[2].value, result.rows[0].cells[2].quoted, result.dialect, 'preserve');

    expect(s0).toBe('a');
    expect(s1).toBe('"b"');
    expect(s2).toBe('c');
  });
});
