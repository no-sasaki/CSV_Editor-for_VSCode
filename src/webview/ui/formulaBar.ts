import { SelectionState } from '../grid/selection';
import { TableDataPayload } from '../../shared/protocol';
import { Table } from '../../model/Table';

export class FormulaBar {
  private nameBox: HTMLElement;
  private valueBox: HTMLElement;

  constructor(nameBox: HTMLElement, valueBox: HTMLElement) {
    this.nameBox = nameBox;
    this.valueBox = valueBox;
  }

  public update(data: TableDataPayload, selection: SelectionState): void {
    const r = selection.focusRow;
    const c = selection.focusCol;
    const colLabel = Table.getColumnLabel(c);
    this.nameBox.textContent = `${colLabel}${r + 1}`;

    const realRowIdx = data.viewOrder[r] ?? r;
    const row = data.rows[realRowIdx];
    const cellVal = row && row.cells[c] ? row.cells[c].value : '';
    this.valueBox.textContent = cellVal;
  }
}
