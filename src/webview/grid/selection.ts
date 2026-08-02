export interface CellRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface SelectionState {
  /** Shift 操作開始位置。範囲の端ではなく固定する。 */
  anchorRow: number;
  anchorCol: number;
  focusRow: number;
  focusCol: number;
  ranges: CellRange[];
}

/**
 * 範囲の正規化 (min/max の昇順化)
 */
export function normalizeRange(range: CellRange): CellRange {
  return {
    startRow: Math.min(range.startRow, range.endRow),
    startCol: Math.min(range.startCol, range.endCol),
    endRow: Math.max(range.startRow, range.endRow),
    endCol: Math.max(range.startCol, range.endCol),
  };
}

/**
 * 初期選択状態を作成する
 */
export function createInitialSelection(row = 0, col = 0): SelectionState {
  return {
    anchorRow: row,
    anchorCol: col,
    focusRow: row,
    focusCol: col,
    ranges: [{ startRow: row, startCol: col, endRow: row, endCol: col }],
  };
}

/**
 * フォーカスおよび単一セル選択を設定する
 */
export function selectCell(row: number, col: number): SelectionState {
  return {
    anchorRow: row,
    anchorCol: col,
    focusRow: row,
    focusCol: col,
    ranges: [{ startRow: row, startCol: col, endRow: row, endCol: col }],
  };
}

/**
 * Shift 選択ではアンカーを固定し、フォーカスだけを移動する。
 */
export function expandSelection(state: SelectionState, targetRow: number, targetCol: number): SelectionState {
  return {
    ...state,
    focusRow: targetRow,
    focusCol: targetCol,
    ranges: [
      {
        startRow: state.anchorRow,
        startCol: state.anchorCol,
        endRow: targetRow,
        endCol: targetCol,
      },
    ],
  };
}

/**
 * 指定のセル (row, col) が選択範囲に含まれているか判定する (純粋関数)
 */
export function isCellSelected(state: SelectionState, row: number, col: number): boolean {
  for (const range of state.ranges) {
    const norm = normalizeRange(range);
    if (row >= norm.startRow && row <= norm.endRow && col >= norm.startCol && col <= norm.endCol) {
      return true;
    }
  }
  return false;
}
