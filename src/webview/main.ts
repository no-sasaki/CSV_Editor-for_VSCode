import { HostToWebviewMessage, WebviewToHostMessage, TableMetaPayload, RowData } from '../shared/protocol';
import { LayoutConfig, calculateColumnOffsets, hitTestCell, autoFitColumnWidth } from './grid/layout';
import { SelectionState, createInitialSelection, selectCell, expandSelection } from './grid/selection';
import { handleKeyNavigation } from './grid/keymap';
import { CanvasGridRenderer } from './grid/renderer';
import { AccessibilityManager } from './ui/a11y';
import { StatusBar } from './ui/statusBar';
import { FormulaBar } from './ui/formulaBar';

declare function acquireVsCodeApi(): {
  postMessage(message: WebviewToHostMessage): void;
  setState(state: unknown): void;
  getState(): unknown;
};

const vscode = acquireVsCodeApi();

let tableMeta: TableMetaPayload | null = null;
const loadedRows = new Map<number, RowData>();

const layoutConfig: LayoutConfig = {
  rowHeight: 24,
  headerHeight: 26,
  rowHeaderWidth: 50,
  defaultColWidth: 100,
  colWidths: {},
  rowHeights: {},
  wrapText: false,
};

let selection: SelectionState = createInitialSelection(0, 0);
let scrollTop = 0;
let scrollLeft = 0;
let isMouseDown = false;

const container = document.getElementById('grid-container') || document.body;
container.style.display = 'flex';
container.style.flexDirection = 'column';
container.style.width = '100vw';
container.style.height = '100vh';
container.style.overflow = 'hidden';
container.style.backgroundColor = '#1e1e1e';

const formulaBarDiv = document.createElement('div');
formulaBarDiv.style.display = 'flex';
formulaBarDiv.style.alignItems = 'center';
formulaBarDiv.style.height = '28px';
formulaBarDiv.style.borderBottom = '1px solid #3c3c3c';
formulaBarDiv.style.padding = '0 8px';
formulaBarDiv.style.backgroundColor = '#252526';

const nameBox = document.createElement('div');
nameBox.style.width = '60px';
nameBox.style.fontWeight = 'bold';
nameBox.style.borderRight = '1px solid #3c3c3c';
nameBox.style.marginRight = '8px';

const valueBox = document.createElement('div');
valueBox.style.flex = '1';
valueBox.style.whiteSpace = 'nowrap';
valueBox.style.overflow = 'hidden';

formulaBarDiv.appendChild(nameBox);
formulaBarDiv.appendChild(valueBox);
container.appendChild(formulaBarDiv);

const canvasContainer = document.createElement('div');
canvasContainer.style.flex = '1';
canvasContainer.style.position = 'relative';
canvasContainer.style.overflow = 'hidden';
container.appendChild(canvasContainer);

const canvas = document.createElement('canvas');
canvas.style.position = 'absolute';
canvas.style.top = '0';
canvas.style.left = '0';
canvasContainer.appendChild(canvas);

const statusBarDiv = document.createElement('div');
statusBarDiv.style.height = '22px';
statusBarDiv.style.backgroundColor = '#007acc';
statusBarDiv.style.color = '#ffffff';
statusBarDiv.style.fontSize = '12px';
statusBarDiv.style.display = 'flex';
statusBarDiv.style.alignItems = 'center';
statusBarDiv.style.padding = '0 8px';
container.appendChild(statusBarDiv);

const renderer = new CanvasGridRenderer(canvas);
const a11y = new AccessibilityManager(canvasContainer);
const statusBar = new StatusBar(statusBarDiv);
const formulaBar = new FormulaBar(nameBox, valueBox);

const offscreenCanvas = document.createElement('canvas');
const offscreenCtx = offscreenCanvas.getContext('2d')!;

function fetchVisibleRowsIfNeeded(): void {
  if (!tableMeta) return;
  const visibleRowCount = Math.ceil((canvasContainer.clientHeight - layoutConfig.headerHeight) / layoutConfig.rowHeight);
  const startRow = Math.max(0, Math.floor(scrollTop / layoutConfig.rowHeight) - 50);
  const endRow = Math.min(tableMeta.totalRows - 1, startRow + visibleRowCount + 100);

  vscode.postMessage({
    type: 'fetchRows',
    startRow,
    endRow,
  });
}

function resizeCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  const width = canvasContainer.clientWidth;
  const height = canvasContainer.clientHeight;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  fetchVisibleRowsIfNeeded();
  render();
}

window.addEventListener('resize', resizeCanvas);

function render(): void {
  if (!tableMeta) return;

  renderer.render(tableMeta, loadedRows, layoutConfig, selection, scrollTop, scrollLeft);
  a11y.updateFocusState(tableMeta, loadedRows, selection);
  statusBar.update(tableMeta, selection, renderer.currentFps);
  formulaBar.update(tableMeta, loadedRows, selection);
}

canvasContainer.addEventListener('wheel', (e: WheelEvent) => {
  if (!tableMeta) return;
  e.preventDefault();

  scrollTop = Math.max(0, scrollTop + e.deltaY);
  scrollLeft = Math.max(0, scrollLeft + e.deltaX);

  fetchVisibleRowsIfNeeded();
  render();
}, { passive: false });

// CSV-VIEW-011 / 014 ダブルクリック自動最適化ハンドラ
canvasContainer.addEventListener('dblclick', (e: MouseEvent) => {
  if (!tableMeta) return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  // 左上コーナー (全選択位置): CSV-VIEW-014 全体最適化
  if (x < layoutConfig.rowHeaderWidth && y < layoutConfig.headerHeight) {
    const allRows = Array.from(loadedRows.values());
    for (let c = 0; c < tableMeta.totalCols; c++) {
      layoutConfig.colWidths[c] = autoFitColumnWidth(c, allRows, offscreenCtx);
    }
    saveConfig();
    render();
    return;
  }

  // 列ヘッダーダブルクリック: CSV-VIEW-011 列幅自動最適化
  if (y < layoutConfig.headerHeight && x >= layoutConfig.rowHeaderWidth) {
    const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
    const contentX = x - layoutConfig.rowHeaderWidth + scrollLeft + layoutConfig.rowHeaderWidth;
    for (let c = 0; c < tableMeta.totalCols; c++) {
      const rightEdge = colOffsets[c + 1];
      if (Math.abs(contentX - rightEdge) < 8) {
        const allRows = Array.from(loadedRows.values());
        layoutConfig.colWidths[c] = autoFitColumnWidth(c, allRows, offscreenCtx);
        saveConfig();
        render();
        break;
      }
    }
  }
});

function saveConfig(): void {
  vscode.postMessage({
    type: 'saveConfig',
    config: {
      defaultRowHeight: layoutConfig.rowHeight,
      defaultColWidth: layoutConfig.defaultColWidth,
      colWidths: layoutConfig.colWidths,
      rowHeights: layoutConfig.rowHeights,
      showRowNumbers: true,
      wrapText: layoutConfig.wrapText,
    },
  });
}

canvasContainer.addEventListener('mousedown', (e: MouseEvent) => {
  if (!tableMeta) return;
  a11y.focus();

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
  const hit = hitTestCell(x, y, scrollTop, scrollLeft, tableMeta.totalRows, tableMeta.totalCols, layoutConfig, colOffsets);

  if (hit) {
    isMouseDown = true;
    if (e.shiftKey) {
      selection = expandSelection(selection, hit.row, hit.col);
    } else {
      selection = selectCell(hit.row, hit.col);
    }
    render();
  }
});

window.addEventListener('mousemove', (e: MouseEvent) => {
  if (!isMouseDown || !tableMeta) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
  const hit = hitTestCell(x, y, scrollTop, scrollLeft, tableMeta.totalRows, tableMeta.totalCols, layoutConfig, colOffsets);

  if (hit) {
    selection = expandSelection(selection, hit.row, hit.col);
    render();
  }
});

window.addEventListener('mouseup', () => {
  isMouseDown = false;
});

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (!tableMeta) return;

  const visibleRowCount = Math.floor((canvasContainer.clientHeight - layoutConfig.headerHeight) / layoutConfig.rowHeight);

  const nextSelection = handleKeyNavigation(selection, {
    key: e.key,
    shiftKey: e.shiftKey,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    rowCount: tableMeta.totalRows,
    columnCount: tableMeta.totalCols,
    visibleRowCount,
  });

  if (nextSelection) {
    e.preventDefault();
    selection = nextSelection;

    const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
    const targetY = layoutConfig.headerHeight + selection.focusRow * layoutConfig.rowHeight;
    const targetX = colOffsets[selection.focusCol];

    if (targetY - scrollTop < layoutConfig.headerHeight) {
      scrollTop = selection.focusRow * layoutConfig.rowHeight;
    } else if (targetY + layoutConfig.rowHeight - scrollTop > canvasContainer.clientHeight) {
      scrollTop = (selection.focusRow + 1) * layoutConfig.rowHeight - (canvasContainer.clientHeight - layoutConfig.headerHeight);
    }

    if (targetX - scrollLeft < layoutConfig.rowHeaderWidth) {
      scrollLeft = targetX - layoutConfig.rowHeaderWidth;
    } else if (targetX + (layoutConfig.colWidths[selection.focusCol] ?? layoutConfig.defaultColWidth) - scrollLeft > canvasContainer.clientWidth) {
      scrollLeft = colOffsets[selection.focusCol + 1] - canvasContainer.clientWidth;
    }

    fetchVisibleRowsIfNeeded();
    render();
  }
});

window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'init':
      tableMeta = msg.data;
      if (msg.data.config) {
        layoutConfig.rowHeight = msg.data.config.defaultRowHeight ?? layoutConfig.rowHeight;
        layoutConfig.defaultColWidth = msg.data.config.defaultColWidth ?? layoutConfig.defaultColWidth;
        layoutConfig.colWidths = msg.data.config.colWidths ?? layoutConfig.colWidths;
        layoutConfig.wrapText = msg.data.config.wrapText ?? layoutConfig.wrapText;
      }
      loadedRows.clear();
      resizeCanvas();
      break;
    case 'rowsData':
      for (let i = 0; i < msg.rows.length; i++) {
        loadedRows.set(msg.startRow + i, msg.rows[i]);
      }
      render();
      break;
    case 'updateConfig':
      layoutConfig.colWidths = msg.config.colWidths ?? layoutConfig.colWidths;
      layoutConfig.wrapText = msg.config.wrapText ?? layoutConfig.wrapText;
      render();
      break;
  }
});

vscode.postMessage({ type: 'ready' });
