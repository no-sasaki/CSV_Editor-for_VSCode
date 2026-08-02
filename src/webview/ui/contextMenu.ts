export interface MenuItem {
  label: string;
  action: () => void;
  disabled?: boolean;
}

export class ContextMenu {
  private container: HTMLDivElement;
  private currentItems: MenuItem[] = [];

  constructor(parentElement: HTMLElement) {
    this.container = document.createElement('div');
    this.container.style.position = 'absolute';
    this.container.style.display = 'none';
    this.container.style.backgroundColor = '#252526';
    this.container.style.border = '1px solid #454545';
    this.container.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.4)';
    this.container.style.padding = '4px 0';
    this.container.style.zIndex = '1000';
    this.container.style.minWidth = '160px';
    this.container.style.fontFamily = 'sans-serif';
    this.container.style.fontSize = '13px';
    this.container.style.color = '#cccccc';

    parentElement.appendChild(this.container);

    // 画面外クリックで閉じる
    window.addEventListener('mousedown', (e) => {
      if (!this.container.contains(e.target as Node)) {
        this.hide();
      }
    });
    // 右クリック時にデフォルトメニューを出さない
    window.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
  }

  public show(x: number, y: number, items: MenuItem[]) {
    this.currentItems = items;
    this.container.innerHTML = '';
    
    for (const item of items) {
      const itemDiv = document.createElement('div');
      itemDiv.textContent = item.label;
      itemDiv.style.padding = '4px 16px';
      itemDiv.style.cursor = item.disabled ? 'default' : 'pointer';
      itemDiv.style.opacity = item.disabled ? '0.5' : '1';
      
      if (!item.disabled) {
        itemDiv.addEventListener('mouseenter', () => {
          itemDiv.style.backgroundColor = '#094771';
          itemDiv.style.color = '#ffffff';
        });
        itemDiv.addEventListener('mouseleave', () => {
          itemDiv.style.backgroundColor = 'transparent';
          itemDiv.style.color = '#cccccc';
        });
        itemDiv.addEventListener('click', () => {
          this.hide();
          item.action();
        });
      }
      
      this.container.appendChild(itemDiv);
    }

    this.container.style.display = 'block';
    
    // 画面外にはみ出さないように調整
    const rect = this.container.getBoundingClientRect();
    if (x + rect.width > window.innerWidth) {
      x -= rect.width;
    }
    if (y + rect.height > window.innerHeight) {
      y -= rect.height;
    }
    
    this.container.style.left = `${x}px`;
    this.container.style.top = `${y}px`;
  }

  public hide() {
    this.container.style.display = 'none';
  }
}
