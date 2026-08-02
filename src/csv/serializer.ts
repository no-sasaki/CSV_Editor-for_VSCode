import { Dialect, DEFAULT_DIALECT } from './dialect';

export type QuoteMode = 'preserve' | 'as-needed' | 'always' | 'never';

/**
 * 1つのセル値を指定された Dialect および QuoteMode に従ってシリアライズする (CSV-FMT-013 / limitations.md L-5)
 */
export function serializeCell(
  value: string,
  quoted: boolean,
  dialect: Dialect = DEFAULT_DIALECT,
  quoteMode: QuoteMode = 'preserve'
): string {
  const { delimiter, quoteChar, escapeChar } = dialect;

  if (quoteChar.length === 0 || quoteMode === 'never') {
    return value;
  }

  // 区切り文字、引用符、改行文字が含まれている場合は CSV 形式維持のために引用必須
  const mustQuote =
    value.includes(delimiter) ||
    value.includes('\n') ||
    value.includes('\r') ||
    value.includes(quoteChar);

  let shouldQuote = false;
  switch (quoteMode) {
    case 'always':
      shouldQuote = true;
      break;
    case 'as-needed':
      shouldQuote = mustQuote;
      break;
    case 'preserve':
    default:
      shouldQuote = quoted || mustQuote;
      break;
  }

  if (!shouldQuote) {
    return value;
  }

  // エスケープ処理
  let escapedValue = value;
  if (escapeChar === '\\') {
    escapedValue = value.replace(new RegExp(`\\\\|${escapeRegExp(quoteChar)}`, 'g'), (m) => `\\${m}`);
  } else {
    // 重複エスケープ (例: " -> "")
    escapedValue = value.replace(new RegExp(escapeRegExp(quoteChar), 'g'), `${quoteChar}${quoteChar}`);
  }

  return `${quoteChar}${escapedValue}${quoteChar}`;
}

/**
 * 1行分のセル配列をシリアライズする
 */
export function serializeRow(
  cells: { value: string; quoted: boolean }[],
  dialect: Dialect = DEFAULT_DIALECT,
  lineEnding?: string,
  quoteMode: QuoteMode = 'preserve'
): string {
  const serializedCells = cells.map((cell) => serializeCell(cell.value, cell.quoted, dialect, quoteMode));
  const rowStr = serializedCells.join(dialect.delimiter);
  return rowStr + (lineEnding !== undefined ? lineEnding : dialect.lineEnding);
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
