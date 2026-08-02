import { parseCsv, ParseResult, Row } from '../csv/parser';

export interface TextChangeRange {
  /** 変更前のテキスト上の開始オフセット */
  startOffset: number;
  /** 変更前のテキスト上の終了オフセット */
  oldEndOffset: number;
  /** 挿入・置き換えられた新しいテキスト */
  newText: string;
}

/**
 * ADR-4: テキスト変更に対してインクリメンタル（差分）再パースを行う
 * 打ち切り判定: 行境界における引用符開閉状態が変更前と一致した時点で打ち切り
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

  // 2. チャンクサイズ（最初は約1500文字）で切り出して部分パースし、早期打ち切りを図る
  let chunkSize = 1500;
  let partialResult: ParseResult | null = null;
  let syncRowIdxInOld = -1;
  let syncRowIdxInPartial = -1;

  while (reparseStartOffset < newFullText.length) {
    const textChunk = newFullText.slice(reparseStartOffset, reparseStartOffset + chunkSize);
    partialResult = parseCsv(textChunk, oldResult.dialect);

    // チャンク内で旧結果との同期位置（打ち切り位置）を探す
    for (let pIdx = 0; pIdx < partialResult.rows.length; pIdx++) {
      const pRow = partialResult.rows[pIdx];
      const absolutePRowStart = reparseStartOffset + pRow.start;

      // 変更箇所より後ろで、改行により安定した行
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
          break; // 早期打ち切り成功！
        }
      }
    }

    if (syncRowIdxInOld !== -1 || reparseStartOffset + chunkSize >= newFullText.length) {
      break;
    }

    // 打ち切り位置が見つからなかった場合、チャンクサイズを拡張して再試行
    chunkSize *= 4;
  }

  // 3. 打ち切り成功時: 差分行だけを合成し、同調以降の旧行はオフセット補正で即座に結合
  if (partialResult && syncRowIdxInOld !== -1 && syncRowIdxInPartial !== -1) {
    const mergedRows: Row[] = [];
    const mergedRowQuoteStates: boolean[] = [];

    // 変更前の行
    for (let i = 0; i < changeStartRowIdx; i++) {
      mergedRows.push(oldResult.rows[i]);
      mergedRowQuoteStates.push(oldResult.rowQuoteStates[i]);
    }

    // 変更～同期位置までの部分再パース行
    for (let i = 0; i < syncRowIdxInPartial; i++) {
      const pRow = partialResult.rows[i];
      mergedRows.push({
        cells: pRow.cells.map((c) => ({
          ...c,
          start: c.start + reparseStartOffset,
          end: c.end + reparseStartOffset,
        })),
        start: pRow.start + reparseStartOffset,
        end: pRow.end + reparseStartOffset,
        lineEnding: pRow.lineEnding,
      });
      mergedRowQuoteStates.push(partialResult.rowQuoteStates[i]);
    }

    // 同期位置以降の旧行（offsetDiff 補正）
    for (let i = syncRowIdxInOld; i < oldResult.rows.length; i++) {
      const oRow = oldResult.rows[i];
      mergedRows.push({
        cells: oRow.cells.map((c) => ({
          ...c,
          start: c.start + offsetDiff,
          end: c.end + offsetDiff,
        })),
        start: oRow.start + offsetDiff,
        end: oRow.end + offsetDiff,
        lineEnding: oRow.lineEnding,
      });
      mergedRowQuoteStates.push(oldResult.rowQuoteStates[i]);
    }

    return {
      rows: mergedRows,
      dialect: oldResult.dialect,
      diagnostics: partialResult.diagnostics,
      rowQuoteStates: mergedRowQuoteStates,
    };
  }

  // 4. フォールバック
  return parseCsv(newFullText, oldResult.dialect);
}
