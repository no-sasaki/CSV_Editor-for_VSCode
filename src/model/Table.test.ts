import { describe, it, expect } from 'vitest';
import { parseCsv } from '../csv/parser';
import { Table } from './Table';

describe('Table Model (ADR-6 viewOrder) Tests', () => {
  it('初期状態の viewOrder は恒等写像 [0, 1, 2...] であり、getRow が正しく実データ行を返すこと', () => {
    const text = 'id,name\n10,Alice\n20,Bob\n';
    const parseResult = parseCsv(text);
    const table = new Table(parseResult);

    expect(table.rowCount).toBe(3);
    expect(table.columnCount).toBe(2);
    expect(table.viewOrder[0]).toBe(0);
    expect(table.viewOrder[1]).toBe(1);
    expect(table.viewOrder[2]).toBe(2);

    expect(table.getRow(1)?.cells[1].value).toBe('Alice');
    expect(table.getCell(2, 1)?.value).toBe('Bob');
  });

  it('viewOrder を反転した場合に getRow が表示順に従って間接参照行を返すこと (ADR-6)', () => {
    const text = 'header\nRow1\nRow2\nRow3\n';
    const parseResult = parseCsv(text);
    const table = new Table(parseResult);

    // viewOrder を逆順に変更 [3, 2, 1, 0]
    table.viewOrder[0] = 3;
    table.viewOrder[1] = 2;
    table.viewOrder[2] = 1;
    table.viewOrder[3] = 0;

    expect(table.getRow(0)?.cells[0].value).toBe('Row3');
    expect(table.getRow(1)?.cells[0].value).toBe('Row2');
    expect(table.getRow(2)?.cells[0].value).toBe('Row1');
    expect(table.getRow(3)?.cells[0].value).toBe('header');
  });

  it('Table.getColumnLabel がアルファベット列記号 (A, B... Z, AA, AB...) を生成できること', () => {
    expect(Table.getColumnLabel(0)).toBe('A');
    expect(Table.getColumnLabel(1)).toBe('B');
    expect(Table.getColumnLabel(25)).toBe('Z');
    expect(Table.getColumnLabel(26)).toBe('AA');
    expect(Table.getColumnLabel(27)).toBe('AB');
    expect(Table.getColumnLabel(51)).toBe('AZ');
    expect(Table.getColumnLabel(52)).toBe('BA');
  });
});
