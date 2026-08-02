/**
 * CSVの方言（Dialect）定義および自動判定機能
 */

export interface Dialect {
  /** 区切り文字 (カンマ ',', タブ '\t', セミコロン ';', パイプ '|' など) */
  delimiter: string;
  /** 引用符 ('"' または "'") */
  quoteChar: string;
  /** エスケープ方式 ('"' の重複エスケープは '"', バックスラッシュエスケープは '\\') */
  escapeChar: string;
  /** 改行コード ('\n', '\r\n', '\r') */
  lineEnding: string;
  /** 先頭行をヘッダーとして扱うか */
  hasHeader: boolean;
}

export const DEFAULT_DIALECT: Dialect = {
  delimiter: ',',
  quoteChar: '"',
  escapeChar: '"',
  lineEnding: '\n',
  hasHeader: false,
};

/**
 * テキストから改行コードを判定する
 */
export function detectLineEnding(text: string): string {
  const crlfIndex = text.indexOf('\r\n');
  const lfIndex = text.indexOf('\n');
  const crIndex = text.indexOf('\r');

  if (crlfIndex !== -1 && (lfIndex === -1 || crlfIndex <= lfIndex)) {
    return '\r\n';
  }
  if (lfIndex !== -1 && (crIndex === -1 || lfIndex < crIndex)) {
    return '\n';
  }
  if (crIndex !== -1) {
    return '\r';
  }
  return '\n';
}

/**
 * テキストから区切り文字を自動判定する
 */
export function detectDelimiter(text: string): string {
  const candidates = [',', '\t', ';', '|'];
  const sampleLines = text.split(/\r?\n|\r/).slice(0, 50).filter((line) => line.trim().length > 0);

  if (sampleLines.length === 0) {
    return ',';
  }

  let bestDelimiter = ',';
  let maxScore = -1;

  for (const cand of candidates) {
    const counts = sampleLines.map((line) => {
      let count = 0;
      let inQuote = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuote = !inQuote;
        } else if (!inQuote && char === cand) {
          count++;
        }
      }
      return count;
    });

    const total = counts.reduce((a, b) => a + b, 0);
    if (total === 0) continue;

    const avg = total / counts.length;
    const variance = counts.reduce((acc, c) => acc + Math.pow(c - avg, 2), 0) / counts.length;
    const score = avg * 10 - variance;

    if (score > maxScore) {
      maxScore = score;
      bestDelimiter = cand;
    }
  }

  return bestDelimiter;
}

/**
 * テキストからエスケープ方式を判定する
 */
export function detectEscapeChar(text: string, quoteChar = '"'): string {
  if (quoteChar.length === 0) return '"';

  const backslashQuote = '\\' + quoteChar;
  const doubleQuote = quoteChar + quoteChar;

  // バックスラッシュエスケープ \" の存在
  const hasBackslash = text.includes(backslashQuote);

  // バックスラッシュを伴わない純粋な二重引用符 "" の存在チェック
  // 例: \"\" はバックスラッシュエスケープ + 閉じ引用符なので純粋な二重エスケープではない
  let hasPureDoubleQuote = false;
  let idx = text.indexOf(doubleQuote);
  while (idx !== -1) {
    if (idx === 0 || text[idx - 1] !== '\\') {
      hasPureDoubleQuote = true;
      break;
    }
    idx = text.indexOf(doubleQuote, idx + 1);
  }

  if (hasBackslash && !hasPureDoubleQuote) {
    return '\\';
  }
  return quoteChar;
}

/**
 * 方言全体の自動判定
 */
export function detectDialect(text: string, options?: Partial<Dialect>): Dialect {
  const lineEnding = options?.lineEnding ?? detectLineEnding(text);
  const delimiter = options?.delimiter ?? detectDelimiter(text);
  const quoteChar = options?.quoteChar ?? '"';
  const escapeChar = options?.escapeChar ?? detectEscapeChar(text, quoteChar);
  const hasHeader = options?.hasHeader ?? false;

  return {
    delimiter,
    quoteChar,
    escapeChar,
    lineEnding,
    hasHeader,
  };
}


