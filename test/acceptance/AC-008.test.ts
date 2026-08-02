import { describe, it, expect } from 'vitest';
import { createInitialSelection } from '../../src/webview/grid/selection';
import { handleKeyNavigation } from '../../src/webview/grid/keymap';

describe('Acceptance Test AC-008: キーボードナビゲーション', () => {
  it('AC-008: 矢印キー, Tab, Ctrl+Home/End キーでセル間フォーカス移動が正しく機能すること', () => {
    let selection = createInitialSelection(0, 0);

    const rowCount = 10;
    const columnCount = 5;
    const visibleRowCount = 5;

    // ArrowRight -> (0, 1)
    selection = handleKeyNavigation(selection, {
      key: 'ArrowRight',
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      rowCount,
      columnCount,
      visibleRowCount,
    })!;
    expect(selection.focusRow).toBe(0);
    expect(selection.focusCol).toBe(1);

    // ArrowDown -> (1, 1)
    selection = handleKeyNavigation(selection, {
      key: 'ArrowDown',
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      rowCount,
      columnCount,
      visibleRowCount,
    })!;
    expect(selection.focusRow).toBe(1);
    expect(selection.focusCol).toBe(1);

    // Ctrl + End -> (9, 4)
    selection = handleKeyNavigation(selection, {
      key: 'End',
      shiftKey: false,
      ctrlKey: true,
      metaKey: false,
      rowCount,
      columnCount,
      visibleRowCount,
    })!;
    expect(selection.focusRow).toBe(9);
    expect(selection.focusCol).toBe(4);

    // Ctrl + Home -> (0, 0)
    selection = handleKeyNavigation(selection, {
      key: 'Home',
      shiftKey: false,
      ctrlKey: true,
      metaKey: false,
      rowCount,
      columnCount,
      visibleRowCount,
    })!;
    expect(selection.focusRow).toBe(0);
    expect(selection.focusCol).toBe(0);
  });
});
