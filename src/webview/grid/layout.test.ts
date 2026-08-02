import { describe, it, expect } from 'vitest';
import { LayoutConfig, calculateColumnOffsets, getVisibleViewport, hitTestCell } from './layout';

describe('Layout Pure Function Tests', () => {
  const config: LayoutConfig = {
    rowHeight: 20,
    headerHeight: 25,
    rowHeaderWidth: 40,
    defaultColWidth: 100,
    colWidths: { 0: 50, 1: 150 }, // col 0 = 50px, col 1 = 150px, others = 100px
    rowHeights: {},
    wrapText: false,
  };

  it('calculateColumnOffsets が正しく累積 x 座標を算出すること', () => {
    const offsets = calculateColumnOffsets(4, config);
    expect(offsets[0]).toBe(40);
    expect(offsets[1]).toBe(90);
    expect(offsets[2]).toBe(240);
    expect(offsets[3]).toBe(340);
    expect(offsets[4]).toBe(440);
  });

  it('getVisibleViewport がスクロール位置から可視表示範囲を正しく算出すること', () => {
    const colOffsets = calculateColumnOffsets(10, config);
    const vp = getVisibleViewport(100, 0, 400, 225, 100, 10, config, colOffsets);

    expect(vp.startRow).toBe(5);
    expect(vp.endRow).toBeGreaterThanOrEqual(14);
    expect(vp.startCol).toBe(0);
  });

  it('hitTestCell がマウス座標から正確なセル (row, col) を判定すること', () => {
    const colOffsets = calculateColumnOffsets(5, config);
    const hit1 = hitTestCell(60, 35, 0, 0, 10, 5, config, colOffsets);
    expect(hit1).toEqual({ row: 0, col: 0 });

    const hit2 = hitTestCell(120, 55, 0, 0, 10, 5, config, colOffsets);
    expect(hit2).toEqual({ row: 1, col: 1 });

    const hitHeader = hitTestCell(20, 10, 0, 0, 10, 5, config, colOffsets);
    expect(hitHeader).toBeNull();
  });
});
