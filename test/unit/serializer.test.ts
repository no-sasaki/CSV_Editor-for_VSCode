import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';
import { detectEscapeChar } from '../../src/csv/dialect';
import { serializeCell, serializeRow } from '../../src/csv/serializer';
import { FIXTURES } from '../fixtures';

describe('Serializer Tests', () => {
  it('無編集ならテキストが1文字も変わらない (ラウンドトリップテスト)', () => {
    for (const fix of FIXTURES) {
      if (fix.text.length === 0 || fix.hasDiagnostic) continue;
      const parseResult = parseCsv(fix.text);

      const reconstructedRows = parseResult.rows.map((row) => {
        return serializeRow(row.cells, parseResult.dialect, row.lineEnding);
      });
      const reconstructedText = reconstructedRows.join('');

      // 完全一致を検証
      expect(reconstructedText).toBe(fix.text);
    }
  });

  it('未編集セルの引用の有無が維持される', () => {
    const csvContent = 'a,"b",c\n';
    const result = parseCsv(csvContent);

    expect(result.rows[0].cells[0].quoted).toBe(false);
    expect(result.rows[0].cells[1].quoted).toBe(true);
    expect(result.rows[0].cells[2].quoted).toBe(false);

    const s0 = serializeCell(result.rows[0].cells[0].value, result.rows[0].cells[0].quoted, result.dialect);
    const s1 = serializeCell(result.rows[0].cells[1].value, result.rows[0].cells[1].quoted, result.dialect);
    const s2 = serializeCell(result.rows[0].cells[2].value, result.rows[0].cells[2].quoted, result.dialect);

    expect(s0).toBe('a');
    expect(s1).toBe('"b"');
    expect(s2).toBe('c');
  });
});
