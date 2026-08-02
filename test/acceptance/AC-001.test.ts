import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';

describe('AC-001: 引用符内カンマ', () => {
  it('CSV-FMT-011: 前提: "東京都,千代田区" を含むCSVがある -> 1つのセルとして表示される', () => {
    const csvContent = '1,"東京都,千代田区",100\n';
    const result = parseCsv(csvContent);

    expect(result.rows[0].cells.length).toBe(3);
    expect(result.rows[0].cells[1].value).toBe('東京都,千代田区');
  });
});
