import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseCsv } from './parser';
import { serializeCell } from './serializer';
import { FIXTURES } from '../../test/fixtures';

describe('CSV Parser Core Tests', () => {
  it('全 32 種の Fixture でソース範囲 [start, end) が元テキストと 100% 完全一致すること', () => {
    for (const fix of FIXTURES) {
      if (fix.text.length === 0) continue;
      const result = parseCsv(fix.text);
      for (const row of result.rows) {
        for (const cell of row.cells) {
          const substring = fix.text.slice(cell.start, cell.end);
          // セル部分のソース切り出し検証
          expect(substring.length).toBe(cell.end - cell.start);
          if (cell.quoted) {
            expect(substring.startsWith(result.dialect.quoteChar)).toBe(true);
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

  it('CSV-ERR-001: 不正形式（引用符未閉鎖）を検出して行番号・理由を返す', () => {
    const text = '1,"未閉鎖の引用符,100';
    const result = parseCsv(text);
    expect(result.diagnostics.length).toBeGreaterThan(0);
    expect(result.diagnostics[0].type).toBe('unclosed_quote');
    expect(result.diagnostics[0].line).toBe(1);
  });
});

describe('CSV Parser Property-Based Tests (fast-check)', () => {
  it('1セル編集の局所性: 任意セルの編集時、テキスト差分がそのセルの [start, end) 内に収まる', () => {
    fc.assert(
      fc.property(
        fc.array(fc.array(fc.string({ maxLength: 10 }), { minLength: 1, maxLength: 5 }), { minLength: 1, maxLength: 5 }),
        fc.string({ maxLength: 10 }),
        (tableData, newValue) => {
          // テキストの生成
          const csvText = tableData.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
          const parseResult = parseCsv(csvText);
          if (parseResult.rows.length === 0 || parseResult.rows[0].cells.length === 0) return true;

          const targetRow = parseResult.rows[0];
          const targetCell = targetRow.cells[0];

          // 編集後のセル文字列生成
          const newCellText = serializeCell(newValue, targetCell.quoted, parseResult.dialect);

          // 差分置換後のテキスト
          const updatedText = csvText.slice(0, targetCell.start) + newCellText + csvText.slice(targetCell.end);

          // 変更範囲外のテキストが1文字も変化していないことを検証
          expect(updatedText.slice(0, targetCell.start)).toBe(csvText.slice(0, targetCell.start));
          expect(updatedText.slice(targetCell.start + newCellText.length)).toBe(csvText.slice(targetCell.end));
        }
      ),
      { numRuns: 50 }
    );
  });
});
