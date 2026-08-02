import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../../src/csv/parser';
import { createFilteredViewOrder } from '../../../src/model/filter';
import { createInjectionEdits, createInjectionPreview } from '../../../src/model/injectionProtection';
import { createSortedViewOrder } from '../../../src/model/sort';
import { Table } from '../../../src/model/Table';
import { editCells } from '../../../src/model/operations/editCells';

describe('並べ替え・フィルター (ADR-6)', () => {
  it('CSV-SORT-001, CSV-SORT-002, CSV-SORT-005, CSV-SORT-006: ヘッダーを固定し複数キーを安定ソートする', () => {
    const table = new Table(parseCsv('id,name,group\n2,Bob,A\n1,Alice,B\n3,Carol,A\n4,Dave,A\n'));
    const order = createSortedViewOrder(table, [
      { columnIndex: 2, direction: 'ascending' },
      { columnIndex: 1, direction: 'descending' },
    ], true);

    expect(order).toEqual([0, 4, 3, 1, 2]);
    table.setViewOrder(order);
    expect(table.getRow(0)?.cells[0].value).toBe('id');
    expect(table.getRow(1)?.cells[1].value).toBe('Dave');
    expect(table.getRow(2)?.cells[1].value).toBe('Carol');

    expect(createSortedViewOrder(table, [{ columnIndex: 2, direction: 'ascending' }], true)).toEqual([0, 4, 3, 1, 2]);
  });

  it('CSV-SORT-003, CSV-SORT-004: 既定は文字列で、明示時だけ数値として並べ替える', () => {
    const table = new Table(parseCsv('value\n10\n2\n'));

    expect(createSortedViewOrder(table, [{ columnIndex: 0, direction: 'ascending' }], true)).toEqual([0, 1, 2]);
    expect(createSortedViewOrder(table, [{ columnIndex: 0, direction: 'ascending', valueKind: 'number' }], true)).toEqual([0, 2, 1]);
  });

  it('CSV-FILTER-001, CSV-FILTER-002: 7種の条件で列フィルターを適用する', () => {
    const table = new Table(parseCsv('name\nAlice\nBob\n\nAL\n'));
    const cases = [
      { operator: 'equals' as const, value: 'Bob', expected: [0, 2] },
      { operator: 'contains' as const, value: 'li', expected: [0, 1] },
      { operator: 'startsWith' as const, value: 'A', expected: [0, 1, 4] },
      { operator: 'endsWith' as const, value: 'b', expected: [0, 2] },
      { operator: 'regex' as const, value: '^A.+e$', expected: [0, 1] },
      { operator: 'empty' as const, expected: [0, 3] },
      { operator: 'notEmpty' as const, expected: [0, 1, 2, 4] },
    ];

    for (const testCase of cases) {
      expect(createFilteredViewOrder(table, [{ columnIndex: 0, ...testCase }], true)).toEqual(testCase.expected);
    }
  });

  it('CSV-FILTER-003, CSV-FILTER-004: 表示対象だけを絞り、非表示行を含む元CSVは変えない', () => {
    const source = 'id,status\n1,show\n2,hide\n3,show\n';
    const table = new Table(parseCsv(source));
    table.setViewOrder(createFilteredViewOrder(table, [{ columnIndex: 1, operator: 'equals', value: 'show' }], true));

    expect(table.rowCount).toBe(3);
    expect(table.sourceRowCount).toBe(4);
    expect(table.getRow(2)?.cells[0].value).toBe('3');
    expect(source).toContain('2,hide');

    const edit = editCells(table, [{ viewRowIndex: 2, colIndex: 1, newValue: 'edited' }]);
    expect(source.slice(edit[0].startOffset, edit[0].endOffset)).toBe('show');
  });
});

describe('CSV インジェクション保護', () => {
  it('CSV-SEC-001: 既定では候補を計算するだけで、確認後の候補だけを局所 Edit にする', () => {
    const source = 'safe,=SUM(A1),+cmd,-minus,@mail\n';
    const table = new Table(parseCsv(source));
    const preview = createInjectionPreview(table);

    expect(preview.map((change) => change.after)).toEqual(["'=SUM(A1)", "'+cmd", "'-minus", "'@mail"]);
    const edits = createInjectionEdits(table, preview.slice(0, 1));
    expect(edits).toHaveLength(1);
    expect(source.slice(edits[0].startOffset, edits[0].endOffset)).toBe('=SUM(A1)');
    expect(edits[0].newText).toBe("'=SUM(A1)");
  });
});
