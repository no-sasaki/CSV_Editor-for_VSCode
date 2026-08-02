import { HostToWebviewMessage, WebviewToHostMessage, TableDataPayload } from '../shared/protocol';
import { LayoutConfig, calculateColumnOffsets, hitTestCell } from './grid/layout';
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

let tableData: TableDataPayload | null = null;
const layoutConfig: LayoutConfig = {
  rowHeight: 24,
  headerHeight: 26,
  rowHeaderWidth: 50,
  defaultColWidth: 100,
  colWidths: {},
};

let selection: SelectionState = createInitialSelection(0, 0);
let scrollTop = 0;
let scrollLeft = 0;

let isMouseDown = false;

// DOM 要素
const container = document.getElementById('grid-container') || document.body;
container.style.display = 'flex';
container.style.flexDirection = 'column';
container.style.width = '100vw';
container.style.height = '100vh';
container.style.overflow = 'hidden';
container.style.backgroundColor = '#1e1e1e';
container.style.color = '#cccccc';
container.style.fontFamily = 'sans-serif';

// 数式バー UI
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
valueBox.style.textOverflow = 'ellipsis';

formulaBarDiv.appendChild(nameBox);
formulaBarDiv.appendChild(valueBox);
container.appendChild(formulaBarDiv);

// メイン Canvas コンテナ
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

// ステータスバー UI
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

function resizeCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  const width = canvasContainer.clientWidth;
  const height = canvasContainer.clientHeight;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  render();
}

window.addEventListener('resize', resizeCanvas);

function render(): void {
  if (!tableData) return;

  renderer.render(tableData, layoutConfig, selection, scrollTop, scrollLeft);
  a11y.updateFocusState(tableData, selection);
  statusBar.update(tableData, selection);
  formulaBar.update(tableData, selection);
}

// ホイールスクロール
canvasContainer.addEventListener('wheel', (e: WheelEvent) => {
  if (!tableData) return;
  e.preventDefault();

  scrollTop = Math.max(0, scrollTop + e.deltaY);
  scrollLeft = Math.max(0, scrollLeft + e.deltaX);

  render();
}, { passive: false });

// マウスクリック & ドラッグ選択
canvasContainer.addEventListener('mousedown', (e: MouseEvent) => {
  if (!tableData) return;
  a11y.focus();

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const colCount = tableData.rows.length > 0 ? tableData.rows[0].cells.length : 0;
  const colOffsets = calculateColumnOffsets(colCount, layoutConfig);
  const hit = hitTestCell(x, y, scrollTop, scrollLeft, tableData.rows.length, colCount, layoutConfig, colOffsets);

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
  if (!isMouseDown || !tableData) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const colCount = tableData.rows.length > 0 ? tableData.rows[0].cells.length : 0;
  const colOffsets = calculateColumnOffsets(colCount, layoutConfig);
  const hit = hitTestCell(x, y, scrollTop, scrollLeft, tableData.rows.length, colCount, layoutConfig, colOffsets);

  if (hit) {
    selection = expandSelection(selection, hit.row, hit.col);
    render();
  }
});

window.addEventListener('mouseup', () => {
  isMouseDown = false;
});

// キーボードナビゲーション
window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (!tableData) return;

  const colCount = tableData.rows.length > 0 ? tableData.rows[0].cells.length : 0;
  const visibleRowCount = Math.floor((canvasContainer.clientHeight - layoutConfig.headerHeight) / layoutConfig.rowHeight);

  const nextSelection = handleKeyNavigation(selection, {
    key: e.key,
    shiftKey: e.shiftKey,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    rowCount: tableData.rows.length,
    columnCount: colCount,
    visibleRowCount,
  });

  if (nextSelection) {
    e.preventDefault();
    selection = nextSelection;

    // フォーカスセルが画面外に出た場合、オートスクロール追従
    const colOffsets = calculateColumnOffsets(colCount, layoutConfig);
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

    render();
  }
});

// ホストからのメッセージ受信
window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'init':
    case 'updateData':
      tableData = msg.data;
      if (msg.data.config) {
        layoutConfig.rowHeight = msg.data.config.defaultRowHeight ?? layoutConfig.rowHeight;
        layoutConfig.defaultColWidth = msg.data.config.defaultColWidth ?? layoutConfig.defaultColWidth;
        layoutConfig.colWidths = msg.data.config.colWidths ?? layoutConfig.colWidths;
      }
      resizeCanvas();
      break;
    case 'updateConfig':
      layoutConfig.colWidths = msg.config.colWidths ?? layoutConfig.colWidths;
      render();
      break;
  }
});

// 準備完了通知
vscode.postMessage({ type: 'ready' });
