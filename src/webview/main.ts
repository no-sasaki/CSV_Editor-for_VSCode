import { HostToWebviewMessage, WebviewToHostMessage, TableMetaPayload, RowData } from '../shared/protocol';
import { LayoutConfig, calculateColumnOffsets, hitTestCell, autoFitColumnWidth } from './grid/layout';
import { SelectionState, createInitialSelection, selectCell, expandSelection, normalizeRange } from './grid/selection';
import { handleKeyNavigation } from './grid/keymap';
import { CanvasGridRenderer } from './grid/renderer';
import { AccessibilityManager } from './ui/a11y';
import { StatusBar } from './ui/statusBar';
import { FormulaBar } from './ui/formulaBar';
import { CellEditor } from './ui/cellEditor';
import { ContextMenu } from './ui/contextMenu';
import { M6Panel } from './ui/m6Panel';
import { FindReplacePanel } from './ui/findReplace';
import { t } from './i18n';
import { parseTsv, preparePasteForSelection, resolvePasteTarget } from './clipboard';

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
let searchMatches: import('../shared/protocol').CellMatch[] = [];

const container = document.getElementById('grid-container') || document.body;
container.style.display = 'flex';
container.style.flexDirection = 'column';
container.style.width = '100vw';
container.style.height = '100vh';
container.style.overflow = 'hidden';
container.style.backgroundColor = '#1e1e1e';

// Canvas へは貼り付けイベントが届かないため、Ctrl+V 時だけこの textarea にフォーカスを移す。
const clipboardBridge = document.createElement('textarea');
clipboardBridge.tabIndex = -1;
clipboardBridge.setAttribute('aria-hidden', 'true');
clipboardBridge.style.position = 'fixed';
clipboardBridge.style.left = '-10000px';
clipboardBridge.style.top = '-10000px';
container.appendChild(clipboardBridge);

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

const encodingWarningBar = document.createElement('div');
encodingWarningBar.style.display = 'none';
encodingWarningBar.style.alignItems = 'center';
encodingWarningBar.style.gap = '8px';
encodingWarningBar.style.padding = '5px 8px';
encodingWarningBar.style.backgroundColor = '#5a3d00';
encodingWarningBar.style.color = '#ffffff';
encodingWarningBar.style.fontSize = '12px';

const encodingWarningText = document.createElement('span');
encodingWarningText.style.flex = '1';
const reopenWithEncodingButton = document.createElement('button');
reopenWithEncodingButton.textContent = t.t('reopenWithEncoding');
reopenWithEncodingButton.addEventListener('click', () => {
  vscode.postMessage({ type: 'reopenWithEncoding' });
});
encodingWarningBar.append(encodingWarningText, reopenWithEncodingButton);
container.appendChild(encodingWarningBar);

const pasteNotice = document.createElement('div');
pasteNotice.setAttribute('role', 'status');
pasteNotice.style.display = 'none';
pasteNotice.style.padding = '5px 8px';
pasteNotice.style.backgroundColor = '#5a3d00';
pasteNotice.style.color = '#ffffff';
pasteNotice.style.fontSize = '12px';
container.appendChild(pasteNotice);

const m6Panel = new M6Panel(container, {
  previewDelimiter: (delimiter) => vscode.postMessage({ type: 'previewDelimiter', delimiter }),
  sort: (keys) => vscode.postMessage({ type: 'sortView', keys }),
  filter: (filters) => vscode.postMessage({ type: 'filterView', filters }),
  clearTransforms: () => vscode.postMessage({ type: 'clearViewTransforms' }),
  previewInjection: () => vscode.postMessage({ type: 'previewInjectionProtection' }),
  applyInjection: (changes) => vscode.postMessage({ type: 'applyInjectionProtection', changes }),
});

const findReplacePanel = new FindReplacePanel(container, {
  search: (searchId, scope, options) => vscode.postMessage({ type: 'searchAll', searchId, scope, options }),
  preview: (searchId, scope, options, replaceText) => vscode.postMessage({ type: 'getReplacePreview', searchId, scope, options, replaceText }),
  replaceOne: (searchId, options, replaceText, target) => vscode.postMessage({ type: 'replaceOne', searchId, options, replaceText, target: { viewRowIndex: target.cell.viewRowIndex, colIndex: target.cell.colIndex, result: target.result } }),
  replaceAll: (searchId, scope, options, replaceText) => vscode.postMessage({ type: 'replaceAll', searchId, scope, options, replaceText }),
  cancel: (searchId) => vscode.postMessage({ type: 'cancelSearch', searchId }),
  activateMatch: (match) => {
    selection = selectCell(match.viewRowIndex, match.colIndex);
    fetchVisibleRowsIfNeeded();
    render();
  },
  getScope: (type) => {
    if (type === 'all') return { type };
    if (type === 'selection') return { type, ranges: selection.ranges };
    if (type === 'row') return { type, indices: Array.from(new Set(selection.ranges.flatMap((range) => {
      const normalized = normalizeRange(range);
      return Array.from({ length: normalized.endRow - normalized.startRow + 1 }, (_, offset) => normalized.startRow + offset);
    }))) };
    return { type, indices: Array.from(new Set(selection.ranges.flatMap((range) => {
      const normalized = normalizeRange(range);
      return Array.from({ length: normalized.endCol - normalized.startCol + 1 }, (_, offset) => normalized.startCol + offset);
    }))) };
  },
  updateHighlights: (matches) => {
    searchMatches = matches;
    render();
  },
});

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

const cellEditor = new CellEditor(
  canvasContainer,
  (row, col, newValue, moveDir) => {
    vscode.postMessage({
      type: 'editCells',
      params: [{ viewRowIndex: row, colIndex: col, newValue }],
    });
    
    // 確定後の移動
    if (tableMeta) {
      if (moveDir === 'down' && row + 1 < tableMeta.totalRows) {
        selection = selectCell(row + 1, col);
      } else if (moveDir === 'right' && col + 1 < tableMeta.totalCols) {
        selection = selectCell(row, col + 1);
      }
      render();
    }
    canvas.focus();
  },
  () => {
    canvas.focus();
  }
);

const contextMenu = new ContextMenu(document.body);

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

  renderer.render(tableMeta, loadedRows, layoutConfig, selection, scrollTop, scrollLeft, searchMatches);
  a11y.updateFocusState(tableMeta, loadedRows, selection);
  statusBar.update(tableMeta, selection, renderer.currentFps);
  formulaBar.update(tableMeta, loadedRows, selection);
  m6Panel.setFocusColumn(selection.focusCol);
}

canvasContainer.addEventListener('wheel', (e: WheelEvent) => {
  if (!tableMeta) return;
  e.preventDefault();

  scrollTop = Math.max(0, scrollTop + e.deltaY);
  scrollLeft = Math.max(0, scrollLeft + e.deltaX);

  fetchVisibleRowsIfNeeded();
  render();
}, { passive: false });

function startEditingCurrentCell(selectAll: boolean, initialValue?: string) {
  if (!tableMeta) return;
  const row = selection.focusRow;
  const col = selection.focusCol;
  const rowData = loadedRows.get(row);
  const cellValue = rowData && col < rowData.cells.length ? rowData.cells[col].value : '';

  const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
  // calculateColumnOffsets は行ヘッダー幅を含む canvasContainer 座標を返す。
  const x = colOffsets[col] - scrollLeft;
  const y = row * layoutConfig.rowHeight - scrollTop + layoutConfig.headerHeight;
  const width = layoutConfig.colWidths[col] ?? layoutConfig.defaultColWidth;
  const height = layoutConfig.rowHeight;

  cellEditor.startEdit(row, col, initialValue !== undefined ? initialValue : cellValue, x, y, width, height, selectAll);
}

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

canvasContainer.addEventListener('dblclick', (e: MouseEvent) => {
  if (!tableMeta || cellEditor.isEditing()) return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
  const hit = hitTestCell(x, y, scrollTop, scrollLeft, tableMeta.totalRows, tableMeta.totalCols, layoutConfig, colOffsets);
  
  if (hit) {
    selection = selectCell(hit.row, hit.col);
    render();
    startEditingCurrentCell(true);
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
    
    // 右クリック時は選択のみ行い、あとでコンテキストメニューを出す
    if (e.button === 2) {
      if (!isCellSelected(selection, hit.row, hit.col)) {
        selection = selectCell(hit.row, hit.col);
      }
    } else {
      if (e.shiftKey) {
        selection = expandSelection(selection, hit.row, hit.col);
      } else {
        selection = selectCell(hit.row, hit.col);
      }
    }
    render();
  }
});

function isCellSelected(sel: SelectionState, r: number, c: number): boolean {
  for (const range of sel.ranges) {
    if (r >= range.startRow && r <= range.endRow && c >= range.startCol && c <= range.endCol) {
      return true;
    }
  }
  return false;
}

function selectedCellsAsTsv(): string {
  const selectedRange = selection.ranges[0];
  const range = selectedRange && normalizeRange(selectedRange);
  if (!range) return '';
  const lines: string[] = [];
  for (let rowIndex = range.startRow; rowIndex <= range.endRow; rowIndex++) {
    const row = loadedRows.get(rowIndex);
    lines.push(Array.from({ length: range.endCol - range.startCol + 1 }, (_, offset) => row?.cells[range.startCol + offset]?.value ?? '').join('\t'));
  }
  return lines.join('\n');
}

async function copySelectionToClipboard(): Promise<void> {
  const text = selectedCellsAsTsv();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Webview で Clipboard API が拒否された場合も、選択済み textarea の標準コピーを利用する。
    clipboardBridge.value = text;
    clipboardBridge.focus();
    clipboardBridge.select();
    document.execCommand('copy');
    a11y.focus();
  }
}

async function cutSelectionToClipboard(): Promise<void> {
  await copySelectionToClipboard();
  const clearParams: { viewRowIndex: number; colIndex: number }[] = [];
  for (const range of selection.ranges) {
    const normalized = normalizeRange(range);
    for (let rowIndex = normalized.startRow; rowIndex <= normalized.endRow; rowIndex++) {
      for (let columnIndex = normalized.startCol; columnIndex <= normalized.endCol; columnIndex++) clearParams.push({ viewRowIndex: rowIndex, colIndex: columnIndex });
    }
  }
  vscode.postMessage({ type: 'clearCells', params: clearParams });
}

async function pasteFromClipboard(): Promise<void> {
  try {
    handleClipboardText(await navigator.clipboard.readText());
  } catch {
    // 読み取り権限がない Webview では、次の Ctrl+V を textarea で受け取る。
    clipboardBridge.value = '';
    clipboardBridge.focus();
  }
}

function handleClipboardText(text: string): void {
  if (text.length === 0) {
    // 画面外 textarea がフォーカスを持ったままにならないよう、空の Clipboard でもグリッドへ戻す。
    a11y.focus();
    return;
  }

  const prepared = preparePasteForSelection(parseTsv(text), selection.ranges[0]);
  if (prepared.kind === 'rejected') {
    pasteNotice.textContent = t.t('pasteSizeMismatch');
    pasteNotice.style.display = 'block';
    a11y.focus();
    return;
  }
  if (prepared.pasteData.length === 0) {
    a11y.focus();
    return;
  }

  const target = resolvePasteTarget(selection.ranges[0], selection.focusRow, selection.focusCol);
  pasteNotice.style.display = 'none';
  vscode.postMessage({
    type: 'paste',
    params: { startViewRowIndex: target.row, startColIndex: target.col, pasteData: prepared.pasteData, expandRowsAndCols: true },
  });
  a11y.focus();
}

canvasContainer.addEventListener('contextmenu', (e: MouseEvent) => {
  e.preventDefault();
  if (!tableMeta) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const colOffsets = calculateColumnOffsets(tableMeta.totalCols, layoutConfig);
  const hit = hitTestCell(x, y, scrollTop, scrollLeft, tableMeta.totalRows, tableMeta.totalCols, layoutConfig, colOffsets);

  if (hit) {
    // ヘッダー領域の判定
    const isRowHeader = x < layoutConfig.rowHeaderWidth;
    const isColHeader = y < layoutConfig.headerHeight;

    const items = [];
    
    // 行ヘッダー上の右クリック
    if (isRowHeader && !isColHeader) {
      items.push({
        label: t.t('insertRowAbove'),
        action: () => vscode.postMessage({ type: 'insertRows', params: { viewRowIndex: hit.row, position: 'above', count: 1 } })
      });
      items.push({ label: t.t('copyRow'), action: () => { void copySelectionToClipboard(); } });
      items.push({ label: t.t('cutRow'), action: () => { void cutSelectionToClipboard(); } });
      items.push({ label: t.t('moveRowUp'), action: () => vscode.postMessage({ type: 'moveRows', params: { viewRowIndices: [hit.row], targetViewRowIndex: Math.max(0, hit.row - 1) } }) });
      items.push({ label: t.t('autoFitRow'), action: () => { layoutConfig.rowHeights[hit.row] = layoutConfig.rowHeight; saveConfig(); render(); } });
      items.push({
        label: t.t('insertRowBelow'),
        action: () => vscode.postMessage({ type: 'insertRows', params: { viewRowIndex: hit.row, position: 'below', count: 1 } })
      });
      items.push({
        label: t.t('deleteRow'),
        action: () => {
          // 選択範囲に含まれる行をすべて削除
          const rowsToDelete = new Set<number>();
          for (const range of selection.ranges) {
            for (let r = range.startRow; r <= range.endRow; r++) rowsToDelete.add(r);
          }
          vscode.postMessage({ type: 'deleteRows', params: { viewRowIndices: Array.from(rowsToDelete) } });
        }
      });
      items.push({ label: t.t('copyColumn'), action: () => { void copySelectionToClipboard(); } });
      items.push({ label: t.t('cutColumn'), action: () => { void cutSelectionToClipboard(); } });
      items.push({ label: t.t('autoFitColumn'), action: () => { layoutConfig.colWidths[hit.col] = autoFitColumnWidth(hit.col, Array.from(loadedRows.values()), offscreenCtx); saveConfig(); render(); } });
      items.push({ label: t.t('sortAscending'), action: () => vscode.postMessage({ type: 'sortView', keys: [{ columnIndex: hit.col, direction: 'ascending' }] }) });
      items.push({ label: t.t('sortDescending'), action: () => vscode.postMessage({ type: 'sortView', keys: [{ columnIndex: hit.col, direction: 'descending' }] }) });
      items.push({ label: t.t('filterNotEmpty'), action: () => vscode.postMessage({ type: 'filterView', filters: [{ columnIndex: hit.col, operator: 'notEmpty' }] }) });
    } else if (isColHeader && !isRowHeader) {
      items.push({
        label: t.t('insertColumnLeft'),
        action: () => vscode.postMessage({ type: 'insertCols', params: { colIndex: hit.col, position: 'left', count: 1 } })
      });
      items.push({ label: t.t('copy'), action: () => { void copySelectionToClipboard(); } });
      items.push({ label: t.t('cut'), action: () => { void cutSelectionToClipboard(); } });
      items.push({ label: t.t('paste'), action: () => { void pasteFromClipboard(); } });
      items.push({ label: t.t('search'), action: () => findReplacePanel.open(false) });
      items.push({ label: t.t('replace'), action: () => findReplacePanel.open(true) });
      items.push({
        label: t.t('insertColumnRight'),
        action: () => vscode.postMessage({ type: 'insertCols', params: { colIndex: hit.col, position: 'right', count: 1 } })
      });
      items.push({
        label: t.t('deleteColumn'),
        action: () => {
          const colsToDelete = new Set<number>();
          for (const range of selection.ranges) {
            for (let c = range.startCol; c <= range.endCol; c++) colsToDelete.add(c);
          }
          vscode.postMessage({ type: 'deleteCols', params: { colIndices: Array.from(colsToDelete) } });
        }
      });
      // ユーザー指摘2: moveCols の右移動には薄いラッパとして + 2 を渡す必要がある。
      // (ここでは簡単にメニューだけ追加しておく。実際はドラッグなどから呼ばれる)
      items.push({
        label: t.t('moveColumnLeft'),
        action: () => vscode.postMessage({ type: 'moveCols', params: { colIndices: [hit.col], targetColIndex: hit.col - 1 } })
      });
      items.push({
        label: t.t('moveColumnRight'),
        action: () => vscode.postMessage({ type: 'moveCols', params: { colIndices: [hit.col], targetColIndex: hit.col + 2 } })
      });
    } else {
      // 通常セルのコンテキストメニュー
      items.push({
        label: t.t('clearCells'),
        action: () => {
          const clearParams = [];
          for (const range of selection.ranges) {
            for (let r = range.startRow; r <= range.endRow; r++) {
              for (let c = range.startCol; c <= range.endCol; c++) {
                clearParams.push({ viewRowIndex: r, colIndex: c });
              }
            }
          }
          vscode.postMessage({ type: 'clearCells', params: clearParams });
        }
      });
      items.push({ label: t.t('search'), action: () => findReplacePanel.open(false) });
      items.push({ label: t.t('replace'), action: () => findReplacePanel.open(true) });
    }

    if (items.length > 0) {
      contextMenu.show(e.clientX, e.clientY, items);
    }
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
  const target = e.target;
  if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)) return;
  if (!tableMeta || cellEditor.isEditing()) return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    findReplacePanel.open(false);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
    e.preventDefault();
    findReplacePanel.open(true);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    e.preventDefault();
    void copySelectionToClipboard();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
    e.preventDefault();
    void cutSelectionToClipboard();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
    // preventDefault すると標準の paste イベントが発火しないため、ここでは抑止しない。
    clipboardBridge.value = '';
    clipboardBridge.focus();
    return;
  }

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
  } else if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault();
    startEditingCurrentCell(true);
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    const clearParams: { viewRowIndex: number; colIndex: number }[] = [];
    for (const range of selection.ranges) {
      for (let r = range.startRow; r <= range.endRow; r++) {
        for (let c = range.startCol; c <= range.endCol; c++) {
          clearParams.push({ viewRowIndex: r, colIndex: c });
        }
      }
    }
    vscode.postMessage({
      type: 'clearCells',
      params: clearParams,
    });
  } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    // 直接入力開始
    startEditingCurrentCell(false, e.key);
    e.preventDefault();
  }
});

window.addEventListener('paste', (e: ClipboardEvent) => {
  if (cellEditor.isEditing() || !tableMeta) return;
  e.preventDefault();
  const text = e.clipboardData?.getData('text/plain');
  handleClipboardText(text ?? '');
});

window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'init':
      tableMeta = msg.data;
      // 文書変更後の検索結果は古いセル値・文字位置を指すため、再検索まで描画しない。
      searchMatches = [];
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
    case 'searchResult':
      findReplacePanel.setSearchResult(msg.searchId, msg.matches, msg.error);
      break;
    case 'replacePreview':
      findReplacePanel.setPreview(msg.searchId, msg.preview);
      break;
    case 'replaceProgress':
      findReplacePanel.setProgress(msg.searchId, msg.progress);
      break;
    case 'replaceDone':
      findReplacePanel.setDone(msg.searchId, msg.error);
      break;
    case 'encodingWarning':
      // セル値を HTML として解釈しないため、案内文も textContent 経由で表示する。
      encodingWarningText.textContent = msg.message;
      encodingWarningBar.style.display = 'flex';
      break;
    case 'delimiterPreview':
      m6Panel.showDelimiterPreview(msg.rows);
      break;
    case 'injectionPreview':
      m6Panel.showInjectionPreview(msg.changes);
      break;
  }
});

vscode.postMessage({ type: 'ready' });
