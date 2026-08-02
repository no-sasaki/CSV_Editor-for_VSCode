import { SelectionState, normalizeRange } from '../grid/selection';
import { TableMetaPayload } from '../../shared/protocol';
import { t } from '../i18n';

export class StatusBar {
  private element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  public update(meta: TableMetaPayload, selection: SelectionState, fps = 60): void {
    const totalRows = meta.totalRows;
    const totalCols = meta.totalCols;

    let selInfo = t.t('noSelection');
    if (selection.ranges.length > 0) {
      const norm = normalizeRange(selection.ranges[0]);
      const rCount = norm.endRow - norm.startRow + 1;
      const cCount = norm.endCol - norm.startCol + 1;
      const totalCells = rCount * cCount;

      if (rCount === 1 && cCount === 1) {
        selInfo = t.t('selectedCell', { row: norm.startRow + 1, column: norm.startCol + 1 });
      } else {
        selInfo = t.t('selectedCells', { rows: rCount, columns: cCount, cells: totalCells });
      }
    }

    const diagCount = meta.diagnostics.length;
    const diagText = diagCount > 0 ? ` ⚠️ ${t.t('errorsWarnings', { count: diagCount })}` : '';

    this.element.textContent = t.t('status', { rows: totalRows, columns: totalCols, selection: selInfo, diagnostics: diagText, fps });
  }
}
