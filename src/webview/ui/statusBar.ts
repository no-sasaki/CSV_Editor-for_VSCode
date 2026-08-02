import { SelectionState, normalizeRange } from '../grid/selection';
import { TableMetaPayload } from '../../shared/protocol';

export class StatusBar {
  private element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  public update(meta: TableMetaPayload, selection: SelectionState, fps = 60): void {
    const totalRows = meta.totalRows;
    const totalCols = meta.totalCols;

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

    const diagCount = meta.diagnostics.length;
    const diagText = diagCount > 0 ? ` ⚠️ エラー・警告: ${diagCount}件` : '';

    this.element.textContent = `${totalRows} 行 × ${totalCols} 列 | ${selInfo}${diagText} | FPS: ${fps} | UTF-8`;
  }
}
