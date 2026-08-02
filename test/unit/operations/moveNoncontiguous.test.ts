import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../../src/csv/parser';
import { Table } from '../../../src/model/Table';
import { moveCols } from '../../../src/model/operations/moveCols';
import { moveRows } from '../../../src/model/operations/moveRows';
import { PureTextEdit } from '../../../src/model/operations/types';

function applyEdits(text: string, edits: PureTextEdit[]): string {
  return [...edits].sort((left, right) => right.startOffset - left.startOffset).reduce(
    (current, edit) => current.slice(0, edit.startOffset) + edit.newText + current.slice(edit.endOffset),
    text
  );
}

describe('非連続移動', () => {
  it('CSV-ROW-024: 非連続行を選択順ではなく元の順序で移動する', () => {
    const text = 'A\nB\nC\nD\nE\n';
    const table = new Table(parseCsv(text));
    const edits = moveRows(table, { viewRowIndices: [3, 1], targetViewRowIndex: 0 }, (start, end) => text.slice(start, end));

    expect(applyEdits(text, edits)).toBe('B\nD\nA\nC\nE\n');
  });

  it('CSV-COL-021: 非連続列を各行で元の順序のまま移動する', () => {
    const text = 'A,B,C,D,E\n1,2,3,4,5\n';
    const table = new Table(parseCsv(text));
    const edits = moveCols(table, { colIndices: [3, 1], targetColIndex: 0 }, (start, end) => text.slice(start, end));

    expect(applyEdits(text, edits)).toBe('B,D,A,C,E\n2,4,1,3,5\n');
  });
});
