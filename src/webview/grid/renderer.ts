import { LayoutConfig, calculateColumnOffsets, getVisibleViewport } from './layout';
import { SelectionState, isCellSelected, normalizeRange } from './selection';
import { TableDataPayload } from '../../shared/protocol';
import { Table } from '../../model/Table';

export class CanvasGridRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context not supported');
    }
    this.ctx = context;
  }

  public render(
    data: TableDataPayload,
    config: LayoutConfig,
    selection: SelectionState,
    scrollTop: number,
    scrollLeft: number
  ): void {
    const dpr = window.devicePixelRatio || 1;
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    // 背景クリア
    ctx.fillStyle = '#1e1e1e';
    ctx.fillRect(0, 0, width, height);

    const rowCount = data.rows.length;
    const colCount = data.rows.length > 0 ? data.rows[0].cells.length : 0;
    const colOffsets = calculateColumnOffsets(colCount, config);

    const viewport = getVisibleViewport(
      scrollTop,
      scrollLeft,
      width,
      height,
      rowCount,
      colCount,
      config,
      colOffsets
    );

    // 診断マップ (行番号 -> Diagnostic[])
    const diagMap = new Map<number, string[]>();
    for (const d of data.diagnostics) {
      if (!diagMap.has(d.line)) diagMap.set(d.line, []);
      diagMap.get(d.line)?.push(d.message);
    }

    // --- 1. グリッドセルの描画 ---
    ctx.font = '13px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
    ctx.textBaseline = 'middle';

    for (let r = viewport.startRow; r <= viewport.endRow; r++) {
      const realRowIdx = data.viewOrder[r] ?? r;
      const rowData = data.rows[realRowIdx];
      if (!rowData) continue;

      const cellY = config.headerHeight + r * config.rowHeight - scrollTop;

      for (let c = viewport.startCol; c <= viewport.endCol; c++) {
        const cellX = colOffsets[c] - scrollLeft;
        const cellW = (config.colWidths[c] ?? config.defaultColWidth);
        const cellH = config.rowHeight;

        const cell = rowData.cells[c];
        const cellVal = cell ? cell.value : '';

        const selected = isCellSelected(selection, r, c);
        const isFocus = selection.focusRow === r && selection.focusCol === c;

        // 背景描画
        if (isFocus) {
          ctx.fillStyle = '#094771';
        } else if (selected) {
          ctx.fillStyle = '#264f78';
        } else {
          ctx.fillStyle = (r % 2 === 0) ? '#252526' : '#1e1e1e';
        }
        ctx.fillRect(cellX, cellY, cellW, cellH);

        // 枠線描画
        ctx.strokeStyle = '#333333';
        ctx.lineWidth = 1;
        ctx.strokeRect(cellX, cellY, cellW, cellH);

        // テキスト描画
        if (cellVal) {
          ctx.fillStyle = '#cccccc';
          ctx.save();
          ctx.beginPath();
          ctx.rect(cellX + 4, cellY, cellW - 8, cellH);
          ctx.clip();
          ctx.fillText(cellVal, cellX + 6, cellY + cellH / 2);
          ctx.restore();
        }

        // 診断警告表示（行番号ベース）
        if (diagMap.has(r + 1)) {
          ctx.strokeStyle = '#f14c4c';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cellX + 2, cellY + cellH - 3);
          ctx.lineTo(cellX + cellW - 2, cellY + cellH - 3);
          ctx.stroke();
        }
      }
    }

    // --- 2. 選択枠線の描画 ---
    if (selection.ranges.length > 0) {
      const norm = normalizeRange(selection.ranges[0]);
      const selX = colOffsets[norm.startCol] - scrollLeft;
      const selY = config.headerHeight + norm.startRow * config.rowHeight - scrollTop;
      const selW = colOffsets[norm.endCol + 1] - colOffsets[norm.startCol];
      const selH = (norm.endRow - norm.startRow + 1) * config.rowHeight;

      ctx.strokeStyle = '#007acc';
      ctx.lineWidth = 2;
      ctx.strokeRect(selX, selY, selW, selH);
    }

    // --- 3. 固定ヘッダーの描画 ---
    // 左上コーナー
    ctx.fillStyle = '#2d2d2d';
    ctx.fillRect(0, 0, config.rowHeaderWidth, config.headerHeight);
    ctx.strokeStyle = '#3c3c3c';
    ctx.strokeRect(0, 0, config.rowHeaderWidth, config.headerHeight);

    // 列ヘッダー (A, B, C...)
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#cccccc';
    for (let c = viewport.startCol; c <= viewport.endCol; c++) {
      const hX = colOffsets[c] - scrollLeft;
      const hW = (config.colWidths[c] ?? config.defaultColWidth);

      ctx.fillStyle = '#2d2d2d';
      ctx.fillRect(hX, 0, hW, config.headerHeight);
      ctx.strokeStyle = '#3c3c3c';
      ctx.strokeRect(hX, 0, hW, config.headerHeight);

      const colLabel = Table.getColumnLabel(c);
      ctx.fillStyle = (selection.focusCol === c) ? '#007acc' : '#aaaaaa';
      ctx.fillText(colLabel, hX + hW / 2 - ctx.measureText(colLabel).width / 2, config.headerHeight / 2);
    }

    // 行ヘッダー (1, 2, 3...)
    for (let r = viewport.startRow; r <= viewport.endRow; r++) {
      const hY = config.headerHeight + r * config.rowHeight - scrollTop;

      ctx.fillStyle = '#2d2d2d';
      ctx.fillRect(0, hY, config.rowHeaderWidth, config.rowHeight);
      ctx.strokeStyle = '#3c3c3c';
      ctx.strokeRect(0, hY, config.rowHeaderWidth, config.rowHeight);

      const rowLabel = String(r + 1);
      ctx.fillStyle = (selection.focusRow === r) ? '#007acc' : '#aaaaaa';
      ctx.fillText(rowLabel, config.rowHeaderWidth / 2 - ctx.measureText(rowLabel).width / 2, hY + config.rowHeight / 2);
    }

    ctx.restore();
  }
}
