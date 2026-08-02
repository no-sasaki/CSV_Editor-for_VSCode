import { Table } from '../model/Table';
import { matchCellsBatch } from './matcher';
import { SearchScope, SearchOptions, CellMatch, MatchResult, ReplacePreviewResult, ReplaceAllProgress } from '../shared/protocol';
import { PureTextEdit } from '../model/operations/types';
import { serializeCell } from '../csv/serializer';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../csv/offsets';
import { createTranslator } from '../shared/i18n';

// キャンセルトークンの簡単な実装
export class CancellationToken {
  private _isCanceled = false;
  get isCanceled() { return this._isCanceled; }
  cancel() { this._isCanceled = true; }
}

/**
 * 検索対象のセルを抽出するジェネレータ（バッチ単位）
 */
function* iterateCellsInScope(
  table: Table,
  scope: SearchScope,
  batchSize = 1000
) {
  let batch: { viewRowIndex: number; colIndex: number; value: string }[] = [];
  
  if (scope.type === 'all') {
    for (let r = 0; r < table.rowCount; r++) {
      const row = table.getRow(r);
      if (!row) continue;
      for (let c = 0; c < row.cells.length; c++) {
        batch.push({ viewRowIndex: r, colIndex: c, value: row.cells[c].value });
        if (batch.length >= batchSize) {
          yield batch;
          batch = [];
        }
      }
    }
  } else if (scope.type === 'selection' && scope.ranges) {
    for (const range of scope.ranges) {
      for (let r = range.startRow; r <= range.endRow; r++) {
        const row = table.getRow(r);
        if (!row) continue;
        for (let c = range.startCol; c <= range.endCol; c++) {
          if (c < row.cells.length) {
            batch.push({ viewRowIndex: r, colIndex: c, value: row.cells[c].value });
            if (batch.length >= batchSize) {
              yield batch;
              batch = [];
            }
          }
        }
      }
    }
  } else if (scope.type === 'row' && scope.indices) {
    for (const r of scope.indices) {
      const row = table.getRow(r);
      if (!row) continue;
      for (let c = 0; c < row.cells.length; c++) {
        batch.push({ viewRowIndex: r, colIndex: c, value: row.cells[c].value });
        if (batch.length >= batchSize) {
          yield batch;
          batch = [];
        }
      }
    }
  } else if (scope.type === 'col' && scope.indices) {
    for (let r = 0; r < table.rowCount; r++) {
      const row = table.getRow(r);
      if (!row) continue;
      for (const c of scope.indices) {
        if (c < row.cells.length) {
          batch.push({ viewRowIndex: r, colIndex: c, value: row.cells[c].value });
          if (batch.length >= batchSize) {
            yield batch;
            batch = [];
          }
        }
      }
    }
  }
  
  if (batch.length > 0) {
    yield batch;
  }
}

/**
 * 非同期でスレッドをブロックせずに検索・置換を全件実行する
 */
export async function executeSearchAllAsync(
  table: Table,
  scope: SearchScope,
  options: SearchOptions,
  token?: CancellationToken
): Promise<{ matches: CellMatch[], error?: string }> {
  const allMatches: CellMatch[] = [];
  
  for (const batch of iterateCellsInScope(table, scope)) {
    if (token?.isCanceled) break;
    
    const res = matchCellsBatch(batch, options);
    if (res.error) return { matches: [], error: res.error };
    
    allMatches.push(...res.matches);
    
    // イベントループを少し解放
    await new Promise(resolve => setImmediate(resolve));
  }
  
  return { matches: allMatches };
}

/**
 * 置換後のテキストを計算する
 */
function computeReplacement(originalValue: string, cellMatch: CellMatch, replaceText: string, isRegex: boolean): string {
  if (!isRegex) {
    let result = originalValue;
    // 後ろから置換すればインデックスがずれない
    const resultsReversed = [...cellMatch.results].sort((a, b) => b.matchIndex - a.matchIndex);
    for (const res of resultsReversed) {
      result = result.substring(0, res.matchIndex) + replaceText + result.substring(res.matchIndex + res.matchLength);
    }
    return result;
  } else {
    // 正規表現の場合は、キャプチャグループの展開 ($1, $2 など) が必要
    // JSのString.prototype.replaceを使うのが最も手軽
    // しかし、matcherがインデックスを返しているので、そこを手動で組み直すことも可能
    // 今回は簡単のため、結果に対して再度replaceをかける（パフォーマンス上の懸念があるため、セル単位で行う）
    // （元のmatchCellsBatchでマッチした部分だけを確実に置換するため）
    
    let result = originalValue;
    const resultsReversed = [...cellMatch.results].sort((a, b) => b.matchIndex - a.matchIndex);
    
    for (const res of resultsReversed) {
      // キャプチャグループの展開 ($1, $2, $&)
      let replacement = replaceText;
      replacement = replacement.replace(/\$&/g, res.matches[0]);
      for (let i = 1; i < res.matches.length; i++) {
        replacement = replacement.replace(new RegExp(`\\$${i}`, 'g'), res.matches[i] ?? '');
      }
      
      result = result.substring(0, res.matchIndex) + replacement + result.substring(res.matchIndex + res.matchLength);
    }
    return result;
  }
}

/** 1件置換でも全置換と同じエスケープ規則・セル範囲計算を利用する。 */
export function generateReplaceOneEdit(
  table: Table,
  target: { viewRowIndex: number; colIndex: number; result: MatchResult },
  options: SearchOptions,
  replaceText: string
): { edit?: PureTextEdit; error?: string } {
  const row = table.getRow(target.viewRowIndex);
  const cell = row?.cells[target.colIndex];
  if (!row || !cell) return { error: createTranslator(options.locale ?? 'en').t('replaceTargetMissing') };

  const replacement = computeReplacement(
    cell.value,
    { viewRowIndex: target.viewRowIndex, colIndex: target.colIndex, results: [target.result] },
    replaceText,
    options.isRegex
  );
  if (replacement === cell.value) return {};

  return {
    edit: {
      startOffset: getAbsoluteCellStart(row, cell),
      endOffset: getAbsoluteCellEnd(row, cell),
      newText: serializeCell(replacement, cell.quoted, table.dialect, 'preserve')
    }
  };
}

/**
 * 置換プレビュー用。最初のN件を返す
 */
export async function getReplacePreviewAsync(
  table: Table,
  scope: SearchScope,
  options: SearchOptions,
  replaceText: string,
  previewLimit = 100,
  token?: CancellationToken
): Promise<ReplacePreviewResult> {
  const previews: ReplacePreviewResult['previews'] = [];
  let totalCount = 0;
  
  for (const batch of iterateCellsInScope(table, scope)) {
    if (token?.isCanceled) break;
    
    const res = matchCellsBatch(batch, options);
    if (res.error) return { totalCount: 0, previews: [], error: res.error };
    
    for (const m of res.matches) {
      totalCount += m.results.length;
      
      if (previews.length < previewLimit) {
        const originalValue = batch.find(c => c.viewRowIndex === m.viewRowIndex && c.colIndex === m.colIndex)!.value;
        const after = computeReplacement(originalValue, m, replaceText, options.isRegex);
        
        previews.push({
          viewRowIndex: m.viewRowIndex,
          colIndex: m.colIndex,
          before: originalValue,
          after
        });
      }
    }
    
    await new Promise(resolve => setImmediate(resolve));
  }
  
  return { totalCount, previews };
}

/**
 * 一括置換を実行し、PureTextEdit[] を返す
 */
export async function generateReplaceAllEditsAsync(
  table: Table,
  scope: SearchScope,
  options: SearchOptions,
  replaceText: string,
  onProgress?: (prog: ReplaceAllProgress) => void,
  token?: CancellationToken
): Promise<{ edits: PureTextEdit[], error?: string }> {
  const edits: PureTextEdit[] = [];
  let processedRows = 0;
  let matchCount = 0;
  const totalRows = table.rowCount;
  const dialect = table.dialect;
  
  for (const batch of iterateCellsInScope(table, scope)) {
    if (token?.isCanceled) break;
    
    const res = matchCellsBatch(batch, options);
    if (res.error) return { edits: [], error: res.error };
    
    for (const m of res.matches) {
      matchCount += m.results.length;
      
      const originalValue = batch.find(c => c.viewRowIndex === m.viewRowIndex && c.colIndex === m.colIndex)!.value;
      const after = computeReplacement(originalValue, m, replaceText, options.isRegex);
      
      if (originalValue !== after) {
        const row = table.getRow(m.viewRowIndex);
        if (row) {
          const cell = row.cells[m.colIndex];
          if (cell) {
            const startOffset = getAbsoluteCellStart(row, cell);
            const endOffset = getAbsoluteCellEnd(row, cell);
            const newTextMinimal = serializeCell(after, cell.quoted, dialect, 'preserve');
            edits.push({
              startOffset,
              endOffset,
              newText: newTextMinimal
            });
          }
        }
      }
    }
    
    // バッチはセル単位なので、行の進行は推測で通知するかバッチ内で最も大きいviewRowIndexを使う
    if (batch.length > 0) {
      processedRows = Math.max(processedRows, batch[batch.length - 1].viewRowIndex);
    }
    
    if (onProgress) {
      onProgress({ processedRows, totalRows, matchCount });
    }
    
    await new Promise(resolve => setImmediate(resolve));
  }
  
  return { edits };
}
