import { ColumnFilterMessage, InjectionPreviewChange, SortKeyMessage } from '../../shared/protocol';

export interface M6PanelActions {
  previewDelimiter: (delimiter: string) => void;
  sort: (keys: SortKeyMessage[]) => void;
  filter: (filters: ColumnFilterMessage[]) => void;
  clearTransforms: () => void;
  previewInjection: () => void;
  applyInjection: (changes: InjectionPreviewChange[]) => void;
}

/** M6 の補助操作を集約し、セル値は常に textContent で表示する。 */
export class M6Panel {
  private readonly preview = document.createElement('pre');
  private readonly injectionPreview = document.createElement('div');
  private readonly shortcuts = document.createElement('div');
  private focusColumn = 0;

  public constructor(parent: HTMLElement, private readonly actions: M6PanelActions) {
    const panel = document.createElement('div');
    panel.style.display = 'flex';
    panel.style.flexWrap = 'wrap';
    panel.style.gap = '6px';
    panel.style.padding = '4px 8px';
    panel.style.background = '#333333';

    const delimiter = document.createElement('select');
    for (const [label, value] of [[',', ','], ['タブ', '\t'], [';', ';'], ['|', '|']] as const) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = `区切り: ${label}`;
      delimiter.appendChild(option);
    }
    delimiter.addEventListener('change', () => this.actions.previewDelimiter(delimiter.value));
    panel.appendChild(delimiter);

    for (const [label, direction] of [['昇順', 'ascending'], ['降順', 'descending']] as const) {
      const button = document.createElement('button');
      button.textContent = label;
      button.addEventListener('click', () => this.actions.sort([{ columnIndex: this.focusColumn, direction }]));
      panel.appendChild(button);
    }

    const filterOperator = document.createElement('select');
    for (const [label, operator] of [['完全一致', 'equals'], ['部分一致', 'contains'], ['前方一致', 'startsWith'], ['後方一致', 'endsWith'], ['正規表現', 'regex'], ['空セル', 'empty'], ['空セル以外', 'notEmpty']] as const) {
      const option = document.createElement('option');
      option.value = operator;
      option.textContent = label;
      filterOperator.appendChild(option);
    }
    const filterValue = document.createElement('input');
    filterValue.placeholder = 'フィルター値';
    const applyFilter = document.createElement('button');
    applyFilter.textContent = 'フィルター';
    applyFilter.addEventListener('click', () => this.actions.filter([{ columnIndex: this.focusColumn, operator: filterOperator.value as ColumnFilterMessage['operator'], value: filterValue.value }]));
    panel.append(filterOperator, filterValue, applyFilter);

    const clear = document.createElement('button');
    clear.textContent = '並べ替え・フィルターを解除';
    clear.addEventListener('click', () => this.actions.clearTransforms());
    const injection = document.createElement('button');
    injection.textContent = '数式対策をプレビュー';
    injection.addEventListener('click', () => this.actions.previewInjection());
    const shortcutButton = document.createElement('button');
    shortcutButton.textContent = 'ショートカット一覧';
    shortcutButton.addEventListener('click', () => {
      this.shortcuts.style.display = this.shortcuts.style.display === 'none' ? 'block' : 'none';
    });
    panel.append(clear, injection, shortcutButton);

    this.preview.style.display = 'none';
    this.preview.style.maxHeight = '120px';
    this.preview.style.overflow = 'auto';
    this.preview.style.flexBasis = '100%';
    this.injectionPreview.style.display = 'none';
    this.injectionPreview.style.flexBasis = '100%';
    this.shortcuts.style.display = 'none';
    this.shortcuts.style.flexBasis = '100%';
    this.shortcuts.style.whiteSpace = 'pre-wrap';
    this.shortcuts.textContent = 'Enter/F2: 編集  Esc: 編集取消  Delete/Backspace: クリア\nCtrl/⌘+矢印: 端へ移動  Page Up/Down: 1画面移動\nTab/Shift+Tab: 次/前のセル  Alt/Option+Enter: セル内改行';
    panel.append(this.preview, this.injectionPreview, this.shortcuts);
    parent.appendChild(panel);
  }

  public setFocusColumn(columnIndex: number): void {
    this.focusColumn = columnIndex;
  }

  public showDelimiterPreview(rows: string[][]): void {
    this.preview.textContent = rows.map((row) => row.join(' | ')).join('\n');
    this.preview.style.display = 'block';
  }

  public showInjectionPreview(changes: InjectionPreviewChange[]): void {
    this.injectionPreview.replaceChildren();
    const message = document.createElement('span');
    message.textContent = changes.length === 0 ? '数式として解釈されうる値はありません。' : `${changes.length} セルを変更します。内容を確認して適用してください。`;
    this.injectionPreview.appendChild(message);
    if (changes.length > 0) {
      const list = document.createElement('div');
      list.textContent = changes.slice(0, 10).map((change) => `行${change.viewRowIndex + 1} 列${change.columnIndex + 1}: ${change.before} → ${change.after}`).join('\n');
      list.style.whiteSpace = 'pre-wrap';
      const apply = document.createElement('button');
      apply.textContent = '確認して適用';
      apply.addEventListener('click', () => this.actions.applyInjection(changes));
      this.injectionPreview.append(list, apply);
    }
    this.injectionPreview.style.display = 'block';
  }
}
