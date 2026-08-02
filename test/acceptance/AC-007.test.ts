import { describe, it, expect } from 'vitest';
import { createInitialSelection, expandSelection, isCellSelected, normalizeRange } from '../../src/webview/grid/selection';

describe('Acceptance Test AC-007: セル範囲選択', () => {
  it('AC-007: ドラッグ・Shift操作によりドラッグ範囲内の全セルが選択状態として保持されること', () => {
    // 1. (0,0) を初期選択
    let selection = createInitialSelection(0, 0);
    expect(selection.focusRow).toBe(0);
    expect(selection.focusCol).toBe(0);

    // 2. Shift キー / ドラッグにより (2,2) まで選択範囲を拡張
    selection = expandSelection(selection, 2, 2);

    const norm = normalizeRange(selection.ranges[0]);
    expect(norm.startRow).toBe(0);
    expect(norm.startCol).toBe(0);
    expect(norm.endRow).toBe(2);
    expect(norm.endCol).toBe(2);

    // 3. 範囲内のセル (1,1) や (2,2) が選択状態であること
    expect(isCellSelected(selection, 0, 0)).toBe(true);
    expect(isCellSelected(selection, 1, 1)).toBe(true);
    expect(isCellSelected(selection, 2, 2)).toBe(true);

    // 4. 範囲外のセル (3,3) が選択されていないこと
    expect(isCellSelected(selection, 3, 3)).toBe(false);
  });
});
