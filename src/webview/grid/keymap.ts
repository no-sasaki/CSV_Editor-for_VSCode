import { SelectionState, selectCell, expandSelection } from './selection';

export interface KeyNavigationParams {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  rowCount: number;
  columnCount: number;
  visibleRowCount: number;
}

/**
 * キーボードナビゲーション入力から次の選択状態を計算する (純粋関数)
 */
export function handleKeyNavigation(
  state: SelectionState,
  params: KeyNavigationParams
): SelectionState | null {
  const { key, shiftKey, ctrlKey, metaKey, rowCount, columnCount, visibleRowCount } = params;
  const isCtrl = ctrlKey || metaKey;

  let nextRow = state.focusRow;
  let nextCol = state.focusCol;

  switch (key) {
    case 'ArrowUp':
      nextRow = isCtrl ? 0 : Math.max(0, state.focusRow - 1);
      break;
    case 'ArrowDown':
      nextRow = isCtrl ? rowCount - 1 : Math.min(rowCount - 1, state.focusRow + 1);
      break;
    case 'ArrowLeft':
      nextCol = isCtrl ? 0 : Math.max(0, state.focusCol - 1);
      break;
    case 'ArrowRight':
      nextCol = isCtrl ? columnCount - 1 : Math.min(columnCount - 1, state.focusCol + 1);
      break;
    case 'Home':
      if (isCtrl) {
        nextRow = 0;
        nextCol = 0;
      } else {
        nextCol = 0;
      }
      break;
    case 'End':
      if (isCtrl) {
        nextRow = rowCount - 1;
        nextCol = columnCount - 1;
      } else {
        nextCol = columnCount - 1;
      }
      break;
    case 'PageUp':
      nextRow = Math.max(0, state.focusRow - visibleRowCount);
      break;
    case 'PageDown':
      nextRow = Math.min(rowCount - 1, state.focusRow + visibleRowCount);
      break;
    case 'Tab':
      if (shiftKey) {
        if (state.focusCol > 0) {
          nextCol = state.focusCol - 1;
        } else if (state.focusRow > 0) {
          nextRow = state.focusRow - 1;
          nextCol = columnCount - 1;
        }
      } else {
        if (state.focusCol < columnCount - 1) {
          nextCol = state.focusCol + 1;
        } else if (state.focusRow < rowCount - 1) {
          nextRow = state.focusRow + 1;
          nextCol = 0;
        }
      }
      break;
    default:
      return null;
  }

  if (nextRow === state.focusRow && nextCol === state.focusCol && key !== 'Tab') {
    // 変化なし
  }

  if (shiftKey && key !== 'Tab') {
    return expandSelection(state, nextRow, nextCol);
  } else {
    return selectCell(nextRow, nextCol);
  }
}
