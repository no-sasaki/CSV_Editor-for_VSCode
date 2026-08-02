import { SelectionState } from '../grid/selection';
import { TableMetaPayload, RowData } from '../../shared/protocol';
import { Table } from '../../model/Table';

export class FormulaBar {
  private nameBox: HTMLElement;
  private valueBox: HTMLElement;

  constructor(nameBox: HTMLElement, valueBox: HTMLElement) {
    this.nameBox = nameBox;
    this.valueBox = valueBox;
  }

  public update(meta: TableMetaPayload, loadedRows: Map<number, RowData>, selection: SelectionState): void {
    const r = selection.focusRow;
    const c = selection.focusCol;
    const colLabel = Table.getColumnLabel(c);
    this.nameBox.textContent = `${colLabel}${r + 1}`;

    const realRowIdx = (meta.isIdentityViewOrder || !meta.viewOrder) ? r : meta.viewOrder[r] ?? r;
    const row = loadedRows.get(realRowIdx);
    const cellVal = row && row.cells[c] ? row.cells[c].value : '';
    this.valueBox.textContent = cellVal;
  }
}
