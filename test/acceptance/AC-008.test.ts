import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/csv/parser';
import { Table } from '../../src/model/Table';

describe('Acceptance Test AC-008: 末尾セル移動 (CSV-KEY-001)', () => {
  it('AC-008: 末尾に空行・空列が含まれるデータにおいて、値が存在する最終行×最終列の交点へ移動すること', () => {
    // 末尾に空セル・空行が含まれる CSV
    const text = 'id,name,,\n10,Alice,,\n,,,\n,,,\n';
    const parseResult = parseCsv(text);
    const table = new Table(parseResult);

    expect(table.rowCount).toBe(4);

    const lastContentCell = table.findLastContentCell();

    // 0-indexed で行 index 1 ("10,Alice"), 列 index 1 ("Alice") が最終交点 (CSV-KEY-001)
    expect(lastContentCell.row).toBe(1);
    expect(lastContentCell.col).toBe(1);
  });
});
