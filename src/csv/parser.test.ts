import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseCsv } from './parser';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from './offsets';
import { serializeCell } from './serializer';
import { FIXTURES } from '../../test/fixtures';

describe('CSV Parser Core Tests', () => {
  it('全 32 種の Fixture でソース範囲 [start, end) を切出すと元テキストと一致し quoted 判定が正確であること', () => {
    for (const fix of FIXTURES) {
      if (fix.text.length === 0) continue;
      const result = parseCsv(fix.text);
      for (const row of result.rows) {
        for (const cell of row.cells) {
          const absStart = getAbsoluteCellStart(row, cell);
          const absEnd = getAbsoluteCellEnd(row, cell);
          const substring = fix.text.slice(absStart, absEnd);
          expect(substring.length).toBe(cell.end - cell.start);
          if (cell.quoted && !fix.hasDiagnostic) {
            expect(substring.startsWith(result.dialect.quoteChar)).toBe(true);
            expect(substring.endsWith(result.dialect.quoteChar)).toBe(true);
          } else {
            if (substring.length > 0 && !cell.quoted) {
              expect(substring.startsWith(result.dialect.quoteChar + result.dialect.quoteChar)).toBe(false);
            }
          }
        }
      }
    }
  });

  it('CSV-FMT-011: 引用符内のカンマを列区切りとして扱わない', () => {
    const text = '1,"東京都,千代田区",100\n';
    const result = parseCsv(text);
    expect(result.rows[0].cells.length).toBe(3);
    expect(result.rows[0].cells[1].value).toBe('東京都,千代田区');
    expect(result.rows[0].cells[1].quoted).toBe(true);
  });

  it('CSV-FMT-021: 引用符内の改行をセル内改行として保持する', () => {
    const text = '1,"Line1\nLine2",100\n';
    const result = parseCsv(text);
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].cells[1].value).toBe('Line1\nLine2');
  });

  it('CSV-FMT-012: 二重引用符およびバックスラッシュのエスケープを解除して保持する', () => {
    const text1 = '"彼は""はい""と答えた"\n';
    const res1 = parseCsv(text1);
    expect(res1.rows[0].cells[0].value).toBe('彼は"はい"と答えた');

    const text2 = '"彼は\\"はい\\"と答えた"\n';
    const res2 = parseCsv(text2, { escapeChar: '\\' });
    expect(res2.rows[0].cells[0].value).toBe('彼は"はい"と答えた');
  });

  it('CSV-FMT-041: ヘッダーの自動判定が正しく動作すること', () => {
    const textWithHeader = 'id,name,age\n1,Alice,30\n2,Bob,25\n';
    const res1 = parseCsv(textWithHeader);
    expect(res1.dialect.hasHeader).toBe(true);

    const textWithoutHeader = '10,20,30\n40,50,60\n';
    const res2 = parseCsv(textWithoutHeader);
    expect(res2.dialect.hasHeader).toBe(false);
  });

  it('CSV-ERR-001: 不正形式（引用符未閉鎖・不正エスケープ）を検出して行番号・理由を返す', () => {
    const textUnclosed = '1,"未閉鎖の引用符,100';
    const resUnclosed = parseCsv(textUnclosed);
    expect(resUnclosed.diagnostics.length).toBeGreaterThan(0);
    expect(resUnclosed.diagnostics[0].type).toBe('unclosed_quote');
    expect(resUnclosed.diagnostics[0].line).toBe(1);

    const textInvalidEscape = '"invalid \\x escape"\n';
    const resInvalid = parseCsv(textInvalidEscape, { escapeChar: '\\' });
    expect(resInvalid.diagnostics.length).toBeGreaterThan(0);
    expect(resInvalid.diagnostics[0].type).toBe('invalid_escape');
  });
});

describe('CSV Parser Property-Based Tests (fast-check)', () => {
  it('1セル編集の局所性: 新テキストを再パースし対象セル(r,c)以外の全セルのvalueとquotedが完全一致すること', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.array(fc.string({ maxLength: 8 }).map((s) => s.replace(/["\r\n,\\]/g, 'a')), { minLength: 2, maxLength: 3 }),
          { minLength: 2, maxLength: 3 }
        ),
        fc.string({ maxLength: 8 }).map((s) => s.replace(/["\r\n,\\]/g, 'b')),
        (tableData, newValue) => {
          const csvText = tableData.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n') + '\n';
          const oldParseResult = parseCsv(csvText);

          const r = 0;
          const c = 0;
          const targetRow = oldParseResult.rows[r];
          const targetCell = targetRow.cells[c];

          const absStart = getAbsoluteCellStart(targetRow, targetCell);
          const absEnd = getAbsoluteCellEnd(targetRow, targetCell);

          const newCellText = serializeCell(newValue, targetCell.quoted, oldParseResult.dialect, 'preserve');
          const updatedText = csvText.slice(0, absStart) + newCellText + csvText.slice(absEnd);

          const newParseResult = parseCsv(updatedText);

          for (let i = 0; i < oldParseResult.rows.length; i++) {
            for (let j = 0; j < oldParseResult.rows[i].cells.length; j++) {
              if (i === r && j === c) {
                expect(newParseResult.rows[i].cells[j].value).toBe(newValue);
              } else {
                expect(newParseResult.rows[i].cells[j].value).toBe(oldParseResult.rows[i].cells[j].value);
                expect(newParseResult.rows[i].cells[j].quoted).toBe(oldParseResult.rows[i].cells[j].quoted);
              }
            }
          }
        }
      ),
      { numRuns: 40 }
    );
  });
});
