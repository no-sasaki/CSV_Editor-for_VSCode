import { describe, it, expect } from 'vitest';
import {
  createInitialSelection,
  selectCell,
  expandSelection,
  normalizeRange,
  isCellSelected,
} from './selection';
import { handleKeyNavigation } from './keymap';

describe('Selection Model Pure Function Tests', () => {
  it('selectCell が指定セルの単一選択範囲を正しく作成すること', () => {
    const sel = selectCell(2, 3);
    expect(sel.focusRow).toBe(2);
    expect(sel.focusCol).toBe(3);
    expect(sel.ranges.length).toBe(1);
    expect(sel.ranges[0]).toEqual({ startRow: 2, startCol: 3, endRow: 2, endCol: 3 });
  });

  it('expandSelection が Anchor からの選択範囲を正しく拡張すること', () => {
    const init = createInitialSelection(1, 1);
    const expanded = expandSelection(init, 4, 3);

    expect(expanded.anchorRow).toBe(1);
    expect(expanded.anchorCol).toBe(1);
    expect(expanded.focusRow).toBe(4);
    expect(expanded.focusCol).toBe(3);
    expect(expanded.ranges[0]).toEqual({ startRow: 1, startCol: 1, endRow: 4, endCol: 3 });
  });

  it('normalizeRange が逆方向選択範囲を正しい昇順バウンディングボックスに変換すること', () => {
    const norm = normalizeRange({ startRow: 5, startCol: 4, endRow: 1, endCol: 2 });
    expect(norm).toEqual({ startRow: 1, startCol: 2, endRow: 5, endCol: 4 });
  });

  it('isCellSelected が範囲内のセルに対して true を返すこと', () => {
    const init = createInitialSelection(1, 1);
    const expanded = expandSelection(init, 3, 3); // row: 1~3, col: 1~3

    expect(isCellSelected(expanded, 2, 2)).toBe(true);
    expect(isCellSelected(expanded, 1, 1)).toBe(true);
    expect(isCellSelected(expanded, 3, 3)).toBe(true);
    expect(isCellSelected(expanded, 0, 0)).toBe(false);
    expect(isCellSelected(expanded, 4, 2)).toBe(false);
  });

  it('CSV-SEL-011: Shift+ArrowDown を3回続けるとアンカーから4行を選択すること', () => {
    let selection = createInitialSelection(2, 1);
    for (let count = 0; count < 3; count++) {
      selection = handleKeyNavigation(selection, {
        key: 'ArrowDown',
        shiftKey: true,
        ctrlKey: false,
        metaKey: false,
        rowCount: 10,
        columnCount: 4,
        visibleRowCount: 5,
      })!;
    }

    expect(selection.focusRow).toBe(5);
    expect(selection.focusCol).toBe(1);
    expect(normalizeRange(selection.ranges[0])).toEqual({ startRow: 2, startCol: 1, endRow: 5, endCol: 1 });
  });
});
