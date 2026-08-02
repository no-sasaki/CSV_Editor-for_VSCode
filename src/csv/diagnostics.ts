/**
 * CSV パース診断メッセージ定義
 */

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  /** 診断種別 */
  type: 'unclosed_quote' | 'invalid_escape' | 'column_mismatch' | 'invalid_encoding';
  /** 重要度 */
  severity: DiagnosticSeverity;
  /** 1-indexed 行番号 */
  line: number;
  /** 1-indexed 列番号 (オプショナル) */
  column?: number;
  /** 日本語のエラー・警告メッセージ */
  message: string;
  /** 対応方法・推奨アクション */
  suggestion: string;
}

export function createUnclosedQuoteDiagnostic(line: number, column?: number): Diagnostic {
  return {
    type: 'unclosed_quote',
    severity: 'error',
    line,
    column,
    message: `${line}行目の引用符が閉じられていません。`,
    suggestion: '末尾に二重引用符 (") を追加するか、エスケープを確認してください。',
  };
}

export function createInvalidEscapeDiagnostic(line: number, column?: number): Diagnostic {
  return {
    type: 'invalid_escape',
    severity: 'warning',
    line,
    column,
    message: `${line}行目に不正なエスケープ文字が含まれています。`,
    suggestion: '二重引用符のエスケープ方式 ("" または \\") が適切か確認してください。',
  };
}

export function createColumnMismatchDiagnostic(
  line: number,
  expectedCols: number,
  actualCols: number
): Diagnostic {
  return {
    type: 'column_mismatch',
    severity: 'warning',
    line,
    message: `${line}行目の列数 (${actualCols}) が想定列数 (${expectedCols}) と一致しません。`,
    suggestion: '不足している列は空セルとして表示され、余剰列は末尾に追加されます。',
  };
}
