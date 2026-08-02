import { Dialect, DEFAULT_DIALECT } from './dialect';

/**
 * 1つのセル値を指定された Dialect および quoted フラグに従ってテキスト断片（ソース置換用）へシリアライズする
 */
export function serializeCell(
  value: string,
  quoted: boolean,
  dialect: Dialect = DEFAULT_DIALECT
): string {
  const { delimiter, quoteChar, escapeChar } = dialect;

  // 区切り文字、引用符、改行文字が含まれている場合は強制的に引用符で囲む
  const mustQuote =
    value.includes(delimiter) ||
    value.includes('\n') ||
    value.includes('\r') ||
    (quoteChar.length > 0 && value.includes(quoteChar));

  const shouldQuote = quoted || mustQuote;

  if (!shouldQuote || quoteChar.length === 0) {
    return value;
  }

  // エスケープ処理
  let escapedValue = value;
  if (escapeChar === '\\') {
    escapedValue = value.replace(new RegExp(`\\\\|${escapeRegExp(quoteChar)}`, 'g'), (m) => `\\${m}`);
  } else {
    // デフォルト: 重複エスケープ (例: " -> "")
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
  lineEnding?: string
): string {
  const serializedCells = cells.map((cell) => serializeCell(cell.value, cell.quoted, dialect));
  const rowStr = serializedCells.join(dialect.delimiter);
  return rowStr + (lineEnding !== undefined ? lineEnding : dialect.lineEnding);
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
