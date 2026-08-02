import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';

describe('AC-011: 不正CSVの通知', () => {
  it('CSV-FMT-051: 前提: 引用符が閉じていない行が存在する -> 対象行番号とエラー理由が表示される', () => {
    const csvContent = '1,"閉じていない引用符,100';
    const result = parseCsv(csvContent);

    expect(result.diagnostics.length).toBeGreaterThan(0);
    const diag = result.diagnostics[0];
    expect(diag.type).toBe('unclosed_quote');
    expect(diag.line).toBe(1);
    expect(diag.message).toContain('1行目の引用符が閉じられていません');
  });
});
