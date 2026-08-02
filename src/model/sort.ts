import { Table } from './Table';

export type SortDirection = 'ascending' | 'descending';
export type SortValueKind = 'text' | 'number' | 'date';

export interface SortKey {
  columnIndex: number;
  direction: SortDirection;
  valueKind?: SortValueKind;
}

function compareValues(left: string, right: string, valueKind: SortValueKind): number {
  if (valueKind === 'number') {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    if (!Number.isNaN(leftNumber) && !Number.isNaN(rightNumber)) return leftNumber - rightNumber;
  }
  if (valueKind === 'date') {
    const leftDate = Date.parse(left);
    const rightDate = Date.parse(right);
    if (!Number.isNaN(leftDate) && !Number.isNaN(rightDate)) return leftDate - rightDate;
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

/** CSV-SORT-001〜006: 文字列を既定に、明示時だけ数値・日付として安定ソートする。 */
export function createSortedViewOrder(table: Table, keys: readonly SortKey[], hasHeader: boolean): number[] {
  const header = hasHeader && table.sourceRowCount > 0 ? [0] : [];
  const dataRows = Array.from(table.viewOrder).filter((sourceIndex) => sourceIndex !== 0 || !hasHeader);
  const decorated = dataRows.map((sourceIndex, originalPosition) => ({ sourceIndex, originalPosition }));

  decorated.sort((left, right) => {
    for (const key of keys) {
      const leftValue = table.getSourceRow(left.sourceIndex)?.cells[key.columnIndex]?.value ?? '';
      const rightValue = table.getSourceRow(right.sourceIndex)?.cells[key.columnIndex]?.value ?? '';
      const comparison = compareValues(leftValue, rightValue, key.valueKind ?? 'text');
      if (comparison !== 0) return key.direction === 'ascending' ? comparison : -comparison;
    }
    return left.originalPosition - right.originalPosition;
  });

  return [...header, ...decorated.map((entry) => entry.sourceIndex)];
}
