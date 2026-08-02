import { describe, it, expect } from 'vitest';
import { autoFitColumnWidth } from '../../src/webview/grid/layout';
import { RowData } from '../../src/shared/protocol';

describe('Acceptance Test AC-007: 列幅の自動調整 (CSV-VIEW-011)', () => {
  it('AC-007: 列境界ダブルクリック時に列内の最大文字長に合わせて列幅が自動調整されること', () => {
    const sampleRows: RowData[] = [
      { start: 0, end: 10, cells: [{ value: 'Short', quoted: false, start: 0, end: 5 }] },
      { start: 11, end: 40, cells: [{ value: 'This is a very long column text content', quoted: false, start: 0, end: 39 }] },
      { start: 41, end: 50, cells: [{ value: 'Medium text', quoted: false, start: 0, end: 11 }] },
    ];

    // ダミー Canvas Context
    const mockCtx = {
      font: '',
      measureText: (text: string) => ({ width: text.length * 8 }),
    } as unknown as CanvasRenderingContext2D;

    const fittedWidth = autoFitColumnWidth(0, sampleRows, mockCtx, 50, 400);

    // 39文字 * 8 + 16 (余白) = 328px
    expect(fittedWidth).toBeGreaterThan(200);
    expect(fittedWidth).toBeLessThanOrEqual(400);
  });
});
