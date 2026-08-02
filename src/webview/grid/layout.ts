import { RowData } from '../../shared/protocol';

export interface LayoutConfig {
  rowHeight: number;
  headerHeight: number;
  rowHeaderWidth: number;
  defaultColWidth: number;
  colWidths: { [colIndex: number]: number };
  rowHeights: { [rowIndex: number]: number };
  wrapText: boolean;
}

export interface ViewportRange {
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
}

/**
 * 各列の x 座標オフセット配列を計算する
 */
export function calculateColumnOffsets(columnCount: number, config: LayoutConfig): number[] {
  const offsets = new Array<number>(columnCount + 1);
  let currentX = config.rowHeaderWidth;
  offsets[0] = currentX;
  for (let i = 0; i < columnCount; i++) {
    const w = config.colWidths[i] ?? config.defaultColWidth;
    currentX += w;
    offsets[i + 1] = currentX;
  }
  return offsets;
}

/**
 * 現在のスクロール位置とキャンバスサイズから、可視表示領域 [startRow, endRow], [startCol, endCol] を算出する (純粋関数)
 */
export function getVisibleViewport(
  scrollTop: number,
  scrollLeft: number,
  canvasWidth: number,
  canvasHeight: number,
  rowCount: number,
  columnCount: number,
  config: LayoutConfig,
  colOffsets: number[]
): ViewportRange {
  const contentHeight = canvasHeight - config.headerHeight;
  const startRow = Math.max(0, Math.floor(scrollTop / config.rowHeight));
  const visibleRowCount = Math.ceil(contentHeight / config.rowHeight) + 1;
  const endRow = Math.min(rowCount - 1, startRow + visibleRowCount);

  const visibleLeft = scrollLeft + config.rowHeaderWidth;
  const visibleRight = visibleLeft + canvasWidth - config.rowHeaderWidth;

  let startCol = 0;
  while (startCol < columnCount && colOffsets[startCol + 1] < visibleLeft) {
    startCol++;
  }

  let endCol = startCol;
  while (endCol < columnCount && colOffsets[endCol] < visibleRight) {
    endCol++;
  }
  endCol = Math.min(columnCount - 1, endCol);

  return {
    startRow: Math.max(0, startRow),
    endRow: Math.max(0, endRow),
    startCol: Math.max(0, startCol),
    endCol: Math.max(0, endCol),
  };
}

/**
 * マウス座標 (canvasX, canvasY) から行・列インデックスを求める (純粋関数)
 */
export function hitTestCell(
  canvasX: number,
  canvasY: number,
  scrollTop: number,
  scrollLeft: number,
  rowCount: number,
  columnCount: number,
  config: LayoutConfig,
  colOffsets: number[]
): { row: number; col: number } | null {
  if (canvasX < config.rowHeaderWidth || canvasY < config.headerHeight) {
    return null;
  }

  const contentY = canvasY - config.headerHeight + scrollTop;
  const row = Math.floor(contentY / config.rowHeight);
  if (row < 0 || row >= rowCount) return null;

  const contentX = canvasX - config.rowHeaderWidth + scrollLeft + config.rowHeaderWidth;
  let col = -1;
  for (let c = 0; c < columnCount; c++) {
    if (contentX >= colOffsets[c] && contentX < colOffsets[c + 1]) {
      col = c;
      break;
    }
  }

  if (col === -1) return null;

  return { row, col };
}

/**
 * CSV-VIEW-011: 列境界のダブルクリック等による列幅自動最適化 (純粋関数)
 */
export function autoFitColumnWidth(
  colIndex: number,
  rows: RowData[],
  ctx: CanvasRenderingContext2D,
  minWidth = 50,
  maxWidth = 400
): number {
  ctx.font = '13px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
  let maxW = minWidth;

  for (const r of rows) {
    const cell = r.cells[colIndex];
    if (cell && cell.value) {
      const textW = ctx.measureText(cell.value).width + 16;
      if (textW > maxW) maxW = textW;
    }
  }

  return Math.min(maxWidth, Math.max(minWidth, Math.ceil(maxW)));
}
