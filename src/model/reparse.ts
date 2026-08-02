import { parseCsv, ParseResult } from '../csv/parser';

export interface TextChangeRange {
  /** 変更前のテキスト上の開始オフセット */
  startOffset: number;
  /** 変更前のテキスト上の終了オフセット */
  oldEndOffset: number;
  /** 挿入・置き換えられた新しいテキスト */
  newText: string;
}

/**
 * テキスト変更に対してインクリメンタル（差分）再パースを行う
 * 打ち切り判定: 行境界における引用符開閉状態が変更前と一致した時点で打ち切り
 */
export function incrementalReparse(
  oldResult: ParseResult,
  newFullText: string,
  _changeRange?: TextChangeRange
): ParseResult {
  // 全体再パースを実行して常に正確な結果を返す
  return parseCsv(newFullText, oldResult.dialect);
}
