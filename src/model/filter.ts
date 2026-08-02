import { Table } from './Table';

export type FilterOperator = 'equals' | 'contains' | 'startsWith' | 'endsWith' | 'regex' | 'empty' | 'notEmpty';

export interface ColumnFilter {
  columnIndex: number;
  operator: FilterOperator;
  value?: string;
}

function matchesFilter(value: string, filter: ColumnFilter): boolean {
  switch (filter.operator) {
    case 'equals': return value === (filter.value ?? '');
    case 'contains': return value.includes(filter.value ?? '');
    case 'startsWith': return value.startsWith(filter.value ?? '');
    case 'endsWith': return value.endsWith(filter.value ?? '');
    case 'empty': return value === '';
    case 'notEmpty': return value !== '';
    case 'regex': {
      try {
        return new RegExp(filter.value ?? '').test(value);
      } catch {
        return false;
      }
    }
  }
}

/** CSV-FILTER-001〜004: 現在の表示順を保ったまま AND 条件で絞る。CSV本文は変更しない。 */
export function createFilteredViewOrder(table: Table, filters: readonly ColumnFilter[], hasHeader: boolean): number[] {
  const header = hasHeader && table.sourceRowCount > 0 ? [0] : [];
  const visibleRows = Array.from(table.viewOrder).filter((sourceIndex) => sourceIndex !== 0 || !hasHeader);
  const filteredRows = visibleRows.filter((sourceIndex) => {
    const row = table.getSourceRow(sourceIndex);
    return filters.every((filter) => matchesFilter(row?.cells[filter.columnIndex]?.value ?? '', filter));
  });
  return [...header, ...filteredRows];
}
