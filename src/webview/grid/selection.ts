export interface CellRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

export interface SelectionState {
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
    focusRow: row,
    focusCol: col,
    ranges: [{ startRow: row, startCol: col, endRow: row, endCol: col }],
  };
}

/**
 * 選択範囲を Anchor (focus) から Target (row, col) へ拡大・更新する
 */
export function expandSelection(state: SelectionState, targetRow: number, targetCol: number): SelectionState {
  const currentRange = state.ranges[0] ?? {
    startRow: state.focusRow,
    startCol: state.focusCol,
    endRow: state.focusRow,
    endCol: state.focusCol,
  };

  return {
    ...state,
    ranges: [
      {
        startRow: currentRange.startRow,
        startCol: currentRange.startCol,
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
