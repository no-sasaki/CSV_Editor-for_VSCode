import { SelectionState } from '../grid/selection';
import { TableMetaPayload, RowData } from '../../shared/protocol';
import { Table } from '../../model/Table';

export class AccessibilityManager {
  private focusElement: HTMLDivElement;
  private liveRegion: HTMLDivElement;

  constructor(container: HTMLElement) {
    this.focusElement = document.createElement('div');
    this.focusElement.tabIndex = 0;
    this.focusElement.setAttribute('role', 'gridcell');
    this.focusElement.style.position = 'absolute';
    this.focusElement.style.width = '1px';
    this.focusElement.style.height = '1px';
    this.focusElement.style.opacity = '0';
    this.focusElement.style.pointerEvents = 'none';
    this.focusElement.style.outline = 'none';

    this.liveRegion = document.createElement('div');
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.style.position = 'absolute';
    this.liveRegion.style.width = '1px';
    this.liveRegion.style.height = '1px';
    this.liveRegion.style.overflow = 'hidden';

    container.appendChild(this.focusElement);
    container.appendChild(this.liveRegion);
  }

  public focus(): void {
    this.focusElement.focus();
  }

  public updateFocusState(meta: TableMetaPayload, loadedRows: Map<number, RowData>, selection: SelectionState): void {
    const r = selection.focusRow;
    const c = selection.focusCol;
    const colLabel = Table.getColumnLabel(c);
    const rowNumber = r + 1;

    const realRowIdx = (meta.isIdentityViewOrder || !meta.viewOrder) ? r : meta.viewOrder[r] ?? r;
    const row = loadedRows.get(realRowIdx);
    const cellVal = row && row.cells[c] ? row.cells[c].value : '';

    const ariaText = `行 ${rowNumber}, 列 ${colLabel}, 値: ${cellVal}`;
    this.focusElement.setAttribute('aria-label', ariaText);
  }

  public announce(message: string): void {
    this.liveRegion.textContent = message;
  }
}
