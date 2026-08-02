import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';
import { serializeCell } from '../../src/csv/serializer';

describe('AC-009: 先頭ゼロの保持', () => {
  it('CSV-EDIT-010: 前提: 値 "00123" を含むCSVがある -> 保存時に数値の 123 へ変換されず保存される', () => {
    const csvContent = 'code,name\n00123,ItemA\n';
    const result = parseCsv(csvContent);

    const cellValue = result.rows[1].cells[0].value;
    expect(cellValue).toBe('00123'); // 型変換されず文字列として保持

    const serialized = serializeCell(cellValue, result.rows[1].cells[0].quoted, result.dialect);
    expect(serialized).toBe('00123');
  });
});
