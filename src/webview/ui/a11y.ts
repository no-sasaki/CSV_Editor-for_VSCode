import { SelectionState } from '../grid/selection';
import { TableDataPayload } from '../../shared/protocol';
import { Table } from '../../model/Table';

export class AccessibilityManager {
  private focusElement: HTMLDivElement;
  private liveRegion: HTMLDivElement;

  constructor(container: HTMLElement) {
    // 不可視フォーカス DOM (ADR-5)
    this.focusElement = document.createElement('div');
    this.focusElement.tabIndex = 0;
    this.focusElement.setAttribute('role', 'gridcell');
    this.focusElement.style.position = 'absolute';
    this.focusElement.style.width = '1px';
    this.focusElement.style.height = '1px';
    this.focusElement.style.opacity = '0';
    this.focusElement.style.pointerEvents = 'none';
    this.focusElement.style.outline = 'none';

    // ライブ領域 (スクリーンリーダー通知)
    this.liveRegion = document.createElement('div');
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.style.position = 'absolute';
    this.liveRegion.style.width = '1px';
    this.liveRegion.style.height = '1px';
    this.liveRegion.style.overflow = 'hidden';
    this.liveRegion.style.clip = 'rect(0, 0, 0, 0)';

    container.appendChild(this.focusElement);
    container.appendChild(this.liveRegion);
  }

  public focus(): void {
    this.focusElement.focus();
  }

  public updateFocusState(data: TableDataPayload, selection: SelectionState): void {
    const r = selection.focusRow;
    const c = selection.focusCol;
    const colLabel = Table.getColumnLabel(c);
    const rowNumber = r + 1;

    const realRowIdx = data.viewOrder[r] ?? r;
    const row = data.rows[realRowIdx];
    const cellVal = row && row.cells[c] ? row.cells[c].value : '';

    const ariaText = `行 ${rowNumber}, 列 ${colLabel}, 値: ${cellVal}`;
    this.focusElement.setAttribute('aria-label', ariaText);
  }

  public announce(message: string): void {
    this.liveRegion.textContent = message;
  }
}
