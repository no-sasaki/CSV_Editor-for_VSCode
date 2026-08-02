import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';

describe('AC-002: セル内改行', () => {
  it('CSV-FMT-021: 前提: 引用符内に改行を含むセルがある -> 改行が行区切りとして扱われず、1つのセル内に表示される', () => {
    const csvContent = '1,"東京都千代田区\n丸の内1-1",100\n';
    const result = parseCsv(csvContent);

    expect(result.rows.length).toBe(1);
    expect(result.rows[0].cells.length).toBe(3);
    expect(result.rows[0].cells[1].value).toBe('東京都千代田区\n丸の内1-1');
  });
});
