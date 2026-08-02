import { executeRegexBatchSafe } from './regexGuard';
import { SearchOptions, MatchResult, CellMatch } from '../shared/protocol';
import { createTranslator } from '../shared/i18n';

export interface BatchMatchResult {
  matches: CellMatch[];
  error?: string;
}

export interface CellInput {
  viewRowIndex: number;
  colIndex: number;
  value: string;
}

/**
 * 複数セルの値に対して一括で検索を行う純粋関数。
 * タイムアウト保護等の安全機構を備える。
 */
export function matchCellsBatch(
  cells: CellInput[],
  options: SearchOptions
): BatchMatchResult {
  if (cells.length === 0 || !options.query) {
    return { matches: [] };
  }

  const { query, isRegex, matchCase, matchCell } = options;
  const translator = createTranslator(options.locale ?? 'en');
  const resultMatches: CellMatch[] = [];

  if (isRegex) {
    let pattern = query;
    let flags = 'g';
    if (!matchCase) flags += 'i';
    
    // セル全体一致の場合は正規表現を修飾する
    if (matchCell) {
      pattern = `^(?:${pattern})$`;
    }

    try {
      // 構文チェック
      new RegExp(pattern, flags);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : translator.t('unknownError');
      return { matches: [], error: translator.t('regexSyntaxError', { reason }) };
    }

    const texts = cells.map(c => c.value);
    const regexResult = executeRegexBatchSafe(pattern, flags, texts, 200, translator);

    if (regexResult.error) {
      return { matches: [], error: regexResult.error };
    }

    // arrayIndexごとの結果をグループ化
    const grouped = new Map<number, MatchResult[]>();
    for (const r of regexResult.matches) {
      const list = grouped.get(r.arrayIndex) ?? [];
      list.push({
        matchIndex: r.matchIndex,
        matchLength: r.matches[0].length,
        matches: r.matches
      });
      grouped.set(r.arrayIndex, list);
    }

    for (const [idx, results] of grouped.entries()) {
      const cell = cells[idx];
      resultMatches.push({
        viewRowIndex: cell.viewRowIndex,
        colIndex: cell.colIndex,
        results
      });
    }

  } else {
    // リテラル検索
    const searchStr = matchCase ? query : query.toLowerCase();
    const searchLen = searchStr.length;

    for (const cell of cells) {
      const targetStr = matchCase ? cell.value : cell.value.toLowerCase();
      
      if (matchCell) {
        if (targetStr === searchStr) {
          resultMatches.push({
            viewRowIndex: cell.viewRowIndex,
            colIndex: cell.colIndex,
            results: [{
              matchIndex: 0,
              matchLength: searchLen,
              matches: [cell.value]
            }]
          });
        }
      } else {
        let currentIndex = 0;
        let foundIndex = -1;
        const results: MatchResult[] = [];
        
        while ((foundIndex = targetStr.indexOf(searchStr, currentIndex)) !== -1) {
          results.push({
            matchIndex: foundIndex,
            matchLength: searchLen,
            matches: [cell.value.substring(foundIndex, foundIndex + searchLen)]
          });
          currentIndex = foundIndex + searchLen;
          if (searchLen === 0) break; // 空文字検索の無限ループ防止
        }
        
        if (results.length > 0) {
          resultMatches.push({
            viewRowIndex: cell.viewRowIndex,
            colIndex: cell.colIndex,
            results
          });
        }
      }
    }
  }

  return { matches: resultMatches };
}
