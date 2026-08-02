export class CellEditor {
  private container: HTMLDivElement;
  private input: HTMLTextAreaElement;
  private editing = false;
  private row = -1;
  private col = -1;
  private onCommit: (row: number, col: number, newValue: string, moveDir: 'down' | 'right' | 'none') => void;
  private onCancel: () => void;

  constructor(
    parentElement: HTMLElement,
    onCommit: (row: number, col: number, newValue: string, moveDir: 'down' | 'right' | 'none') => void,
    onCancel: () => void
  ) {
    this.onCommit = onCommit;
    this.onCancel = onCancel;

    this.container = document.createElement('div');
    this.container.style.position = 'absolute';
    this.container.style.display = 'none';
    this.container.style.boxSizing = 'border-box';
    this.container.style.border = '2px solid #007fd4';
    this.container.style.backgroundColor = '#1e1e1e';
    this.container.style.zIndex = '100';

    this.input = document.createElement('textarea');
    this.input.style.width = '100%';
    this.input.style.height = '100%';
    this.input.style.border = 'none';
    this.input.style.outline = 'none';
    this.input.style.resize = 'none';
    this.input.style.backgroundColor = 'transparent';
    this.input.style.color = '#cccccc';
    this.input.style.fontFamily = 'monospace';
    this.input.style.fontSize = '14px';
    this.input.style.padding = '0 4px';
    this.input.style.lineHeight = '24px';
    this.input.style.overflow = 'hidden';

    this.container.appendChild(this.input);
    parentElement.appendChild(this.container);

    this.input.addEventListener('keydown', (e) => this.handleKeyDown(e));
    this.input.addEventListener('blur', () => {
      if (this.editing) {
        this.commit('none');
      }
    });
  }

  public get active(): boolean {
    return this.editing;
  }

  /** グローバル操作が編集中のキーを再解釈しないための問い合わせ口。 */
  public isEditing(): boolean {
    return this.editing;
  }

  public startEdit(
    row: number,
    col: number,
    initialValue: string,
    x: number,
    y: number,
    width: number,
    height: number,
    selectAll: boolean
  ) {
    this.row = row;
    this.col = col;
    this.editing = true;

    this.container.style.left = `${x}px`;
    this.container.style.top = `${y}px`;
    this.container.style.width = `${width}px`;
    this.container.style.height = `${Math.max(height, 24)}px`;
    this.container.style.display = 'block';

    this.input.value = initialValue;
    this.input.focus();

    if (selectAll) {
      this.input.select();
    } else {
      this.input.selectionStart = initialValue.length;
      this.input.selectionEnd = initialValue.length;
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.stopPropagation();
      if (e.altKey) {
        // セル内改行
        e.preventDefault();
        const start = this.input.selectionStart;
        const end = this.input.selectionEnd;
        const val = this.input.value;
        this.input.value = val.substring(0, start) + '\n' + val.substring(end);
        this.input.selectionStart = this.input.selectionEnd = start + 1;
      } else if (e.shiftKey) {
        e.preventDefault();
        // 通常は上移動だが、とりあえず commit だけ
        this.commit('none');
      } else {
        e.preventDefault();
        this.commit('down');
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.cancel();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      this.commit(e.shiftKey ? 'none' : 'right');
    }
  }

  private commit(moveDir: 'down' | 'right' | 'none') {
    if (!this.editing) return;
    this.editing = false;
    this.container.style.display = 'none';
    this.onCommit(this.row, this.col, this.input.value, moveDir);
  }

  private cancel() {
    if (!this.editing) return;
    this.editing = false;
    this.container.style.display = 'none';
    this.onCancel();
  }
}
