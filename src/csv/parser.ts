import { Dialect, detectDialect } from './dialect';
import { Diagnostic, createUnclosedQuoteDiagnostic, createInvalidEscapeDiagnostic, createColumnMismatchDiagnostic } from './diagnostics';

export interface Cell {
  /** エスケープ解除後のセル値 */
  value: string;
  /** 行頭(Row.start)からの相対開始オフセット (ADR-8) */
  start: number;
  /** 行頭(Row.start)からの相対終了オフセット (ADR-8) */
  end: number;
  /** 元テキストで引用符に囲まれていたか */
  quoted: boolean;
}

export interface Row {
  cells: Cell[];
  /** 行の開始絶対オフセット */
  start: number;
  /** 行の終了絶対オフセット（改行文字含む） */
  end: number;
  /** 改行文字 */
  lineEnding: string;
}

export interface ParseResult {
  rows: Row[];
  dialect: Dialect;
  diagnostics: Diagnostic[];
  /** 各行の開始時点の引用符状態 (true: 引用符内, false: 通常状態) */
  rowQuoteStates: boolean[];
}

/**
 * CSVテキストをパースし、各セルのソース位置・引用状態・行の引用状態・診断情報を返す
 */
export function parseCsv(text: string, customDialect?: Partial<Dialect>): ParseResult {
  const dialect = detectDialect(text, customDialect);
  const { delimiter, quoteChar, escapeChar } = dialect;

  const rows: Row[] = [];
  const diagnostics: Diagnostic[] = [];
  const rowQuoteStates: boolean[] = [];

  const textLen = text.length;
  let pos = 0;
  let currentLineNumber = 1;

  let currentCells: Cell[] = [];
  let rowStartPos = 0;
  let inQuoteAtRowStart = false;

  rowQuoteStates.push(inQuoteAtRowStart);

  while (pos < textLen) {
    const cellStartPos = pos;
    let cellQuoted = false;
    let cellValue = '';

    // 改行文字から始まっている場合（空行など）
    if (text[pos] === '\r' || text[pos] === '\n') {
      let lineEnding = '';
      if (text.startsWith('\r\n', pos)) {
        lineEnding = '\r\n';
        pos += 2;
      } else {
        lineEnding = text[pos];
        pos += 1;
      }

      rows.push({
        cells: currentCells,
        start: rowStartPos,
        end: pos,
        lineEnding,
      });

      currentLineNumber++;
      currentCells = [];
      rowStartPos = pos;
      if (pos < textLen) {
        rowQuoteStates.push(false);
      }
      continue;
    }

    // セルのパース開始: 引用符で開始されている場合
    if (quoteChar.length > 0 && text.startsWith(quoteChar, pos)) {
      cellQuoted = true;
      pos += quoteChar.length;

      let closed = false;
      const doubleQuoteStr = quoteChar + quoteChar;

      while (pos < textLen) {
        // バックスラッシュエスケープ
        if (escapeChar === '\\' && text[pos] === '\\') {
          if (pos + 1 < textLen) {
            const nextChar = text[pos + 1];
            if (nextChar === '\\' || nextChar === quoteChar) {
              cellValue += nextChar;
              pos += 2;
              continue;
            } else {
              diagnostics.push(createInvalidEscapeDiagnostic(currentLineNumber, pos - rowStartPos + 1));
              cellValue += text[pos];
              pos++;
              continue;
            }
          }
        }

        // 二重引用符エスケープ (例: "")
        if (escapeChar === quoteChar && text.substring(pos, pos + doubleQuoteStr.length) === doubleQuoteStr) {
          cellValue += quoteChar;
          pos += doubleQuoteStr.length;
          continue;
        }

        // 閉じる引用符
        if (text.substring(pos, pos + quoteChar.length) === quoteChar) {
          pos += quoteChar.length;
          closed = true;
          break;
        }

        cellValue += text[pos];
        pos++;
      }

      if (!closed) {
        diagnostics.push(createUnclosedQuoteDiagnostic(currentLineNumber, cellStartPos - rowStartPos + 1));
      }
    } else {
      // 引用符なしセル
      while (pos < textLen) {
        if (text.startsWith(delimiter, pos) || text[pos] === '\r' || text[pos] === '\n') {
          break;
        }
        cellValue += text[pos];
        pos++;
      }
    }

    const cellEndPos = pos;
    // ADR-8: start / end は行頭(rowStartPos)からの相対オフセットで保持
    currentCells.push({
      value: cellValue,
      start: cellStartPos - rowStartPos,
      end: cellEndPos - rowStartPos,
      quoted: cellQuoted,
    });

    // 区切り文字の処理
    if (pos < textLen && text.startsWith(delimiter, pos)) {
      pos += delimiter.length;
      if (pos >= textLen || text[pos] === '\r' || text[pos] === '\n') {
        currentCells.push({
          value: '',
          start: pos - rowStartPos,
          end: pos - rowStartPos,
          quoted: false,
        });
      }
      continue;
    }

    // 改行文字またはテキスト末尾の処理
    if (pos >= textLen || text[pos] === '\r' || text[pos] === '\n') {
      let lineEnding = '';
      if (pos < textLen) {
        if (text.startsWith('\r\n', pos)) {
          lineEnding = '\r\n';
          pos += 2;
        } else if (text[pos] === '\n') {
          lineEnding = '\n';
          pos += 1;
        } else if (text[pos] === '\r') {
          lineEnding = '\r';
          pos += 1;
        }
      }

      const rowEndPos = pos;
      rows.push({
        cells: currentCells,
        start: rowStartPos,
        end: rowEndPos,
        lineEnding,
      });

      currentLineNumber++;
      currentCells = [];
      rowStartPos = pos;

      if (pos < textLen) {
        inQuoteAtRowStart = false;
        rowQuoteStates.push(inQuoteAtRowStart);
      }
    }
  }

  // 列数の整合性診断
  if (rows.length > 1) {
    const expectedCols = rows[0].cells.length;
    for (let i = 1; i < rows.length; i++) {
      const actualCols = rows[i].cells.length;
      if (actualCols !== expectedCols) {
        diagnostics.push(createColumnMismatchDiagnostic(i + 1, expectedCols, actualCols));
      }
    }
  }

  return {
    rows,
    dialect,
    diagnostics,
    rowQuoteStates,
  };
}
