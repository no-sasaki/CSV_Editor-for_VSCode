import { parseCsv, ParseResult, Row } from '../csv/parser';
import { Diagnostic, createColumnMismatchDiagnostic } from '../csv/diagnostics';

export interface TextChangeRange {
  /** 変更前のテキスト上の開始オフセット */
  startOffset: number;
  /** 変更前のテキスト上の終了オフセット */
  oldEndOffset: number;
  /** 挿入・置き換えられた新しいテキスト */
  newText: string;
}

export interface ContentChange {
  rangeOffset: number;
  rangeLength: number;
  text: string;
}

/**
 * 複数・単一の変更を受け取り、適切な再パース経路（インクリメンタルまたは全体再パース）を選択する。
 */
export function applyContentChanges(
  oldResult: ParseResult,
  fullText: string,
  changes: readonly ContentChange[]
): ParseResult {
  if (changes.length === 1) {
    const change = changes[0];
    const changeRange: TextChangeRange = {
      startOffset: change.rangeOffset,
      oldEndOffset: change.rangeOffset + change.rangeLength,
      newText: change.text,
    };
    return incrementalReparse(oldResult, fullText, changeRange);
  } else {
    // 複数変更（一括置換・貼り付け・複数行削除など）の場合は全体再パースにフォールバック
    return parseCsv(fullText, oldResult.dialect);
  }
}

/**
 * ADR-4 / ADR-8: テキスト変更に対してインクリメンタル（差分）再パースを行う
 * ADR-8 により Cell の start/end は行頭相対オフセット。
 * 同期位置以降の旧 Row は Row.start / Row.end のみを補正し、cells 配列は参照のまま完全再利用する。
 */
export function incrementalReparse(
  oldResult: ParseResult,
  newFullText: string,
  changeRange?: TextChangeRange
): ParseResult {
  if (!changeRange || oldResult.rows.length === 0) {
    return parseCsv(newFullText, oldResult.dialect);
  }

  const { startOffset, oldEndOffset, newText } = changeRange;
  const offsetDiff = newText.length - (oldEndOffset - startOffset);

  // 1. 変更開始オフセットが含まれる行のインデックスを特定
  let changeStartRowIdx = 0;
  for (let i = 0; i < oldResult.rows.length; i++) {
    if (startOffset <= oldResult.rows[i].end) {
      changeStartRowIdx = i;
      break;
    }
  }

  const reparseStartOffset = oldResult.rows[changeStartRowIdx].start;

  // 2. チャンクサイズで切り出して部分パースし、早期打ち切りを図る
  let chunkSize = 800;
  let partialResult: ParseResult | null = null;
  let syncRowIdxInOld = -1;
  let syncRowIdxInPartial = -1;

  while (reparseStartOffset < newFullText.length) {
    const textChunk = newFullText.slice(reparseStartOffset, reparseStartOffset + chunkSize);
    partialResult = parseCsv(textChunk, oldResult.dialect);

    for (let pIdx = 0; pIdx < partialResult.rows.length; pIdx++) {
      const pRow = partialResult.rows[pIdx];
      const absolutePRowStart = reparseStartOffset + pRow.start;

      if (absolutePRowStart > startOffset + newText.length) {
        for (let oIdx = changeStartRowIdx; oIdx < oldResult.rows.length; oIdx++) {
          const expectedOldStart = oldResult.rows[oIdx].start + offsetDiff;
          if (
            absolutePRowStart === expectedOldStart &&
            partialResult.rowQuoteStates[pIdx] === oldResult.rowQuoteStates[oIdx]
          ) {
            syncRowIdxInOld = oIdx;
            syncRowIdxInPartial = pIdx;
            break;
          }
        }
        if (syncRowIdxInOld !== -1) {
          break;
        }
      }
    }

    if (syncRowIdxInOld !== -1 || reparseStartOffset + chunkSize >= newFullText.length) {
      break;
    }

    chunkSize *= 4;
  }

  // 3. 打ち切り成功時: 差分行および Diagnostics の高速合成
  if (partialResult && syncRowIdxInOld !== -1 && syncRowIdxInPartial !== -1) {
    const mergedRows: Row[] = [];
    const mergedRowQuoteStates: boolean[] = [];

    // 変更前の行（完全な参照再利用）
    for (let i = 0; i < changeStartRowIdx; i++) {
      mergedRows.push(oldResult.rows[i]);
      mergedRowQuoteStates.push(oldResult.rowQuoteStates[i]);
    }

    // 変更～同期位置までの部分再パース行
    for (let i = 0; i < syncRowIdxInPartial; i++) {
      const pRow = partialResult.rows[i];
      mergedRows.push({
        cells: pRow.cells, // ★ADR-8: cells 配列と Cell オブジェクトは参照のまま
        start: pRow.start + reparseStartOffset,
        end: pRow.end + reparseStartOffset,
        lineEnding: pRow.lineEnding,
      });
      mergedRowQuoteStates.push(partialResult.rowQuoteStates[i]);
    }

    // 同期位置以降の旧行（★ADR-8: cells は完全参照！ Row の start/end 数値のみ補正）
    for (let i = syncRowIdxInOld; i < oldResult.rows.length; i++) {
      const oRow = oldResult.rows[i];
      mergedRows.push({
        cells: oRow.cells, // ★ADR-8: オブジェクト割り当て数 115万個 -> 0
        start: oRow.start + offsetDiff,
        end: oRow.end + offsetDiff,
        lineEnding: oRow.lineEnding,
      });
      mergedRowQuoteStates.push(oldResult.rowQuoteStates[i]);
    }

    // --- Diagnostics の最適化合成 ---
    const lineDiff = syncRowIdxInPartial - (syncRowIdxInOld - changeStartRowIdx);
    const oldHeaderCols = oldResult.rows[0]?.cells.length ?? 0;
    const newHeaderCols = mergedRows[0]?.cells.length ?? 0;

    // (1) 局所診断 (unclosed_quote, invalid_escape)
    const preLocalDiagnostics = oldResult.diagnostics.filter(
      (d) => d.type !== 'column_mismatch' && d.line < changeStartRowIdx + 1
    );

    const partialLocalDiagnostics = partialResult.diagnostics
      .filter((d) => d.type !== 'column_mismatch')
      .map((d) => ({
        ...d,
        line: d.line + changeStartRowIdx,
      }));

    const postLocalDiagnostics = oldResult.diagnostics
      .filter((d) => d.type !== 'column_mismatch' && d.line >= syncRowIdxInOld + 1)
      .map((d) => ({
        ...d,
        line: d.line + lineDiff,
      }));

    const mergedDiagnostics: Diagnostic[] = [
      ...preLocalDiagnostics,
      ...partialLocalDiagnostics,
      ...postLocalDiagnostics,
    ];

    // (2) 列数不一致 (column_mismatch) 診断の差分マージ
    if (mergedRows.length > 1) {
      const expectedCols = mergedRows[0].cells.length;

      if (oldHeaderCols !== newHeaderCols) {
        // 1行目の列数が変更された場合のみ全体を再検出
        for (let i = 1; i < mergedRows.length; i++) {
          if (mergedRows[i].cells.length !== expectedCols) {
            mergedDiagnostics.push(createColumnMismatchDiagnostic(i + 1, expectedCols, mergedRows[i].cells.length));
          }
        }
      } else {
        // 1行目の列数が不変の場合: 打ち切り前と同調行以降の旧診断を引き継ぎ（全行再計算ループを回避）
        const preColMismatch = oldResult.diagnostics.filter(
          (d) => d.type === 'column_mismatch' && d.line < changeStartRowIdx + 1
        );
        const postColMismatch = oldResult.diagnostics
          .filter((d) => d.type === 'column_mismatch' && d.line >= syncRowIdxInOld + 1)
          .map((d) => ({ ...d, line: d.line + lineDiff }));

        mergedDiagnostics.push(...preColMismatch, ...postColMismatch);

        // 変更部分 (changeStartRowIdx ~ changeStartRowIdx + syncRowIdxInPartial) のみチェック
        for (let i = changeStartRowIdx; i < changeStartRowIdx + syncRowIdxInPartial; i++) {
          if (i > 0 && i < mergedRows.length) {
            if (mergedRows[i].cells.length !== expectedCols) {
              mergedDiagnostics.push(
                createColumnMismatchDiagnostic(i + 1, expectedCols, mergedRows[i].cells.length)
              );
            }
          }
        }
      }
    }

    mergedDiagnostics.sort((a, b) => a.line - b.line);

    return {
      rows: mergedRows,
      dialect: oldResult.dialect,
      diagnostics: mergedDiagnostics,
      rowQuoteStates: mergedRowQuoteStates,
    };
  }

  // 4. フォールバック
  return parseCsv(newFullText, oldResult.dialect);
}
