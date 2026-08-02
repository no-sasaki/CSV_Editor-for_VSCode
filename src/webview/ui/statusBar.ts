import { SelectionState, normalizeRange } from '../grid/selection';
import { TableDataPayload } from '../../shared/protocol';

export class StatusBar {
  private element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  public update(data: TableDataPayload, selection: SelectionState): void {
    const totalRows = data.rows.length;
    const totalCols = data.rows.length > 0 ? data.rows[0].cells.length : 0;

    let selInfo = 'セル選択なし';
    if (selection.ranges.length > 0) {
      const norm = normalizeRange(selection.ranges[0]);
      const rCount = norm.endRow - norm.startRow + 1;
      const cCount = norm.endCol - norm.startCol + 1;
      const totalCells = rCount * cCount;

      if (rCount === 1 && cCount === 1) {
        selInfo = `選択: 行 ${norm.startRow + 1}, 列 ${norm.startCol + 1}`;
      } else {
        selInfo = `選択: ${rCount} 行 × ${cCount} 列 (${totalCells} セル)`;
      }
    }

    const diagCount = data.diagnostics.length;
    const diagText = diagCount > 0 ? ` ⚠️ エラー・警告: ${diagCount}件` : '';

    this.element.textContent = `${totalRows} 行 × ${totalCols} 列 | ${selInfo}${diagText} | UTF-8`;
  }
}
