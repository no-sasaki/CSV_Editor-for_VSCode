import { LayoutConfig, calculateColumnOffsets, getVisibleViewport } from './layout';
import { SelectionState, isCellSelected, normalizeRange } from './selection';
import { CellMatch, TableMetaPayload, RowData } from '../../shared/protocol';
import { Table } from '../../model/Table';

export class CanvasGridRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  // FPS 物理計測カウンター
  private lastFrameTime = performance.now();
  private frameCount = 0;
  private fpsBuffer: number[] = [];
  public currentFps = 60;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context not supported');
    }
    this.ctx = context;
  }

  public render(
    meta: TableMetaPayload,
    loadedRows: Map<number, RowData>,
    config: LayoutConfig,
    selection: SelectionState,
    scrollTop: number,
    scrollLeft: number,
    searchMatches: CellMatch[] = []
  ): void {
    // FPS 計測
    const now = performance.now();
    const delta = now - this.lastFrameTime;
    this.lastFrameTime = now;
    if (delta > 0) {
      const instantFps = 1000 / delta;
      this.fpsBuffer.push(instantFps);
      if (this.fpsBuffer.length > 60) this.fpsBuffer.shift();
      this.currentFps = Math.round(
        this.fpsBuffer.reduce((a, b) => a + b, 0) / this.fpsBuffer.length
      );
      (window as unknown as { lastMeasuredFps: number }).lastMeasuredFps = this.currentFps;
    }

    const dpr = window.devicePixelRatio || 1;
    const width = this.canvas.width / dpr;
    const height = this.canvas.height / dpr;

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#1e1e1e';
    ctx.fillRect(0, 0, width, height);

    const rowCount = meta.totalRows;
    const colCount = meta.totalCols;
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

    const diagMap = new Map<number, string[]>();
    for (const d of meta.diagnostics) {
      if (!diagMap.has(d.line)) diagMap.set(d.line, []);
      diagMap.get(d.line)?.push(d.message);
    }
    const matchMap = new Map<string, CellMatch>();
    for (const match of searchMatches) matchMap.set(`${match.viewRowIndex}:${match.colIndex}`, match);

    ctx.font = '13px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
    ctx.textBaseline = 'middle';

    for (let r = viewport.startRow; r <= viewport.endRow; r++) {
      // rowsData は表示行インデックスでキャッシュする。ADR-6 の実データ行解決はホスト側で完了済み。
      const rowData = loadedRows.get(r);
      const cellY = config.headerHeight + r * config.rowHeight - scrollTop;

      for (let c = viewport.startCol; c <= viewport.endCol; c++) {
        const cellX = colOffsets[c] - scrollLeft;
        const cellW = (config.colWidths[c] ?? config.defaultColWidth);
        const cellH = config.rowHeight;

        const cell = rowData?.cells[c];
        const cellVal = cell ? cell.value : (rowData ? '' : '...');

        const selected = isCellSelected(selection, r, c);
        const isFocus = selection.focusRow === r && selection.focusCol === c;

        if (isFocus) {
          ctx.fillStyle = '#094771';
        } else if (selected) {
          ctx.fillStyle = '#264f78';
        } else {
          ctx.fillStyle = (r % 2 === 0) ? '#252526' : '#1e1e1e';
        }
        ctx.fillRect(cellX, cellY, cellW, cellH);

        ctx.strokeStyle = '#333333';
        ctx.lineWidth = 1;
        ctx.strokeRect(cellX, cellY, cellW, cellH);

        const cellMatch = matchMap.get(`${r}:${c}`);
        if (cellMatch) {
          ctx.fillStyle = '#8a6d00';
          ctx.fillRect(cellX + 1, cellY + 1, cellW - 2, cellH - 2);
        }

        // テキスト描画 (CSV-VIEW-015: wrapText サポート)
        if (cellVal) {
          ctx.fillStyle = '#cccccc';
          ctx.save();
          ctx.beginPath();
          ctx.rect(cellX + 4, cellY, cellW - 8, cellH);
          ctx.clip();

          if (config.wrapText) {
            // 折り返し描画
            const words = cellVal.split('');
            let line = '';
            let lineY = cellY + 10;
            for (const char of words) {
              const testLine = line + char;
              if (ctx.measureText(testLine).width > cellW - 8 && line !== '') {
                ctx.fillText(line, cellX + 6, lineY);
                line = char;
                lineY += 14;
                if (lineY > cellY + cellH - 4) break;
              } else {
                line = testLine;
              }
            }
            if (lineY <= cellY + cellH) {
              ctx.fillText(line, cellX + 6, lineY);
            }
          } else {
            // 単一行描画
            // Canvas 上でも一致した文字列の位置だけを明示する。値は DOM に渡さない。
            if (cellMatch) {
              ctx.fillStyle = '#d7ba00';
              for (const result of cellMatch.results) {
                const prefixWidth = ctx.measureText(cellVal.slice(0, result.matchIndex)).width;
                const matchWidth = ctx.measureText(cellVal.slice(result.matchIndex, result.matchIndex + result.matchLength)).width;
                ctx.fillRect(cellX + 6 + prefixWidth, cellY + 4, matchWidth, cellH - 8);
              }
              ctx.fillStyle = '#cccccc';
            }
            ctx.fillText(cellVal, cellX + 6, cellY + cellH / 2);
          }

          ctx.restore();
        }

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

    // 固定ヘッダー
    ctx.fillStyle = '#2d2d2d';
    ctx.fillRect(0, 0, config.rowHeaderWidth, config.headerHeight);
    ctx.strokeStyle = '#3c3c3c';
    ctx.strokeRect(0, 0, config.rowHeaderWidth, config.headerHeight);

    ctx.font = 'bold 12px sans-serif';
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
