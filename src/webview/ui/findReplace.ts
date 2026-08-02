import { CellMatch, MatchResult, ReplaceAllProgress, ReplacePreviewResult, SearchOptions, SearchScope } from '../../shared/protocol';
import { t } from '../i18n';

interface MatchTarget {
  cell: CellMatch;
  result: MatchResult;
}

export interface FindReplaceActions {
  search: (searchId: string, scope: SearchScope, options: SearchOptions) => void;
  preview: (searchId: string, scope: SearchScope, options: SearchOptions, replaceText: string) => void;
  replaceOne: (searchId: string, options: SearchOptions, replaceText: string, target: MatchTarget) => void;
  replaceAll: (searchId: string, scope: SearchScope, options: SearchOptions, replaceText: string) => void;
  cancel: (searchId: string) => void;
  activateMatch: (match: CellMatch) => void;
  getScope: (type: 'all' | 'selection' | 'row' | 'col') => SearchScope;
  updateHighlights: (matches: CellMatch[]) => void;
}

/** M4-b: Webview からホスト検索エンジンを利用する検索・置換パネル。 */
export class FindReplacePanel {
  private readonly panel = document.createElement('div');
  private readonly query = document.createElement('input');
  private readonly replacement = document.createElement('input');
  private readonly status = document.createElement('span');
  private readonly error = document.createElement('div');
  private readonly preview = document.createElement('div');
  private readonly scope = document.createElement('select');
  private readonly matchCase = document.createElement('input');
  private readonly matchCell = document.createElement('input');
  private readonly regex = document.createElement('input');
  private matches: CellMatch[] = [];
  private matchTargets: MatchTarget[] = [];
  private currentMatch = -1;
  private activeSearchId: string | undefined;

  public constructor(parent: HTMLElement, private readonly actions: FindReplaceActions) {
    this.panel.style.display = 'none';
    this.panel.style.gap = '6px';
    this.panel.style.alignItems = 'center';
    this.panel.style.flexWrap = 'wrap';
    this.panel.style.padding = '6px 8px';
    this.panel.style.background = '#252526';

    this.query.placeholder = t.t('search');
    this.replacement.placeholder = t.t('replace');
    for (const [label, value] of [[t.t('all'), 'all'], [t.t('selection'), 'selection'], [t.t('selectedRows'), 'row'], [t.t('selectedColumns'), 'col']] as const) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      this.scope.appendChild(option);
    }
    this.panel.append(this.query, this.replacement, this.scope, this.checkbox(t.t('matchCase'), this.matchCase), this.checkbox(t.t('matchCell'), this.matchCell), this.checkbox(t.t('regularExpression'), this.regex));
    this.button(t.t('previous'), () => this.navigate(-1));
    this.button(t.t('next'), () => this.navigate(1));
    this.button(t.t('preview'), () => this.requestPreview());
    this.button(t.t('replace'), () => this.replaceOne());
    this.button(t.t('replaceAll'), () => this.replaceAll());
    this.button(t.t('cancel'), () => this.cancel());
    this.status.textContent = t.t('noMatches');
    this.error.style.color = '#f48771';
    this.error.style.flexBasis = '100%';
    this.preview.style.display = 'none';
    this.preview.style.flexBasis = '100%';
    this.preview.style.whiteSpace = 'pre-wrap';
    this.panel.append(this.status, this.error, this.preview);
    parent.appendChild(this.panel);
  }

  public open(withReplace: boolean): void {
    this.panel.style.display = 'flex';
    this.replacement.style.display = withReplace ? 'inline-block' : 'none';
    this.query.focus();
  }

  public setSearchResult(searchId: string, matches: CellMatch[], error?: string): void {
    if (searchId !== this.activeSearchId) return;
    this.showError(error);
    this.matches = matches;
    this.matchTargets = matches.flatMap((cell) => cell.results.map((result) => ({ cell, result })));
    this.currentMatch = this.matchTargets.length > 0 ? 0 : -1;
    this.actions.updateHighlights(matches);
    this.updateStatus();
    if (this.currentMatch >= 0) this.actions.activateMatch(this.matchTargets[this.currentMatch].cell);
  }

  public setPreview(searchId: string, result: ReplacePreviewResult): void {
    if (searchId !== this.activeSearchId) return;
    this.showError(result.error);
    this.preview.textContent = result.error ? '' : `${t.t('previewSummary', { count: result.totalCount })}\n${result.previews.map((item) => t.t('previewEntry', { row: item.viewRowIndex + 1, column: item.colIndex + 1, before: item.before, after: item.after })).join('\n')}`;
    this.preview.style.display = 'block';
  }

  public setProgress(searchId: string, progress: ReplaceAllProgress): void {
    if (searchId === this.activeSearchId) this.status.textContent = t.t('replaceProgress', { processed: progress.processedRows, total: progress.totalRows, matches: progress.matchCount });
  }

  public setDone(searchId: string, error?: string): void {
    if (searchId !== this.activeSearchId) return;
    this.showError(error);
    if (!error) this.status.textContent = t.t('replaceDone');
  }

  private checkbox(label: string, input: HTMLInputElement): HTMLLabelElement {
    input.type = 'checkbox';
    const element = document.createElement('label');
    element.textContent = label;
    element.prepend(input);
    return element;
  }

  private showError(error?: string): void {
    this.error.textContent = error ?? '';
    this.query.setAttribute('aria-invalid', error ? 'true' : 'false');
    this.query.style.outline = error ? '1px solid #f48771' : '';
  }

  private button(label: string, action: () => void): void {
    const element = document.createElement('button');
    element.textContent = label;
    element.addEventListener('click', action);
    this.panel.appendChild(element);
  }

  private options(): SearchOptions {
    return { query: this.query.value, isRegex: this.regex.checked, matchCase: this.matchCase.checked, matchCell: this.matchCell.checked, locale: t.locale };
  }

  private currentScope(): SearchScope {
    return this.actions.getScope(this.scope.value as 'all' | 'selection' | 'row' | 'col');
  }

  private beginSearch(): string {
    const searchId = `find-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.activeSearchId = searchId;
    return searchId;
  }

  private navigate(delta: number): void {
    if (this.matchTargets.length === 0) {
      const searchId = this.beginSearch();
      this.actions.search(searchId, this.currentScope(), this.options());
      return;
    }
    this.currentMatch = (this.currentMatch + delta + this.matchTargets.length) % this.matchTargets.length;
    this.actions.activateMatch(this.matchTargets[this.currentMatch].cell);
    this.updateStatus();
  }

  private updateStatus(): void {
    this.status.textContent = this.currentMatch < 0 ? t.t('noMatches') : t.t('matchPosition', { total: this.matchTargets.length, current: this.currentMatch + 1 });
  }

  private requestPreview(): void {
    const searchId = this.beginSearch();
    this.actions.preview(searchId, this.currentScope(), this.options(), this.replacement.value);
  }

  private replaceOne(): void {
    const target = this.matchTargets[this.currentMatch];
    if (!target) return;
    const searchId = this.beginSearch();
    this.actions.replaceOne(searchId, this.options(), this.replacement.value, target);
  }

  private replaceAll(): void {
    const searchId = this.beginSearch();
    this.actions.replaceAll(searchId, this.currentScope(), this.options(), this.replacement.value);
  }

  private cancel(): void {
    if (this.activeSearchId) this.actions.cancel(this.activeSearchId);
  }
}
