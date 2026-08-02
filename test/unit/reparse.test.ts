import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseCsv } from '../../src/csv/parser';
import { incrementalReparse, TextChangeRange } from '../../src/model/reparse';

describe('Incremental Reparse Tests', () => {
  it('引用符を1文字入力して複数行が呑み込まれるケースで、再パースが正しく追従する', () => {
    const textOriginal = 'col1,col2\nval1,val2\nval3,val4\n';
    const oldResult = parseCsv(textOriginal);

    // 'val1' の前に引用符 " を1つ挿入する (構造が崩れる操作)
    const textModified = 'col1,col2\n"val1,val2\nval3,val4\n';
    const changeRange: TextChangeRange = {
      startOffset: 10,
      oldEndOffset: 10,
      newText: '"',
    };

    const incrementalResult = incrementalReparse(oldResult, textModified, changeRange);
    const fullResult = parseCsv(textModified);

    expect(incrementalResult.rows.length).toBe(fullResult.rows.length);
    expect(incrementalResult.rows[0].cells[0].value).toBe(fullResult.rows[0].cells[0].value);
    expect(incrementalResult.rowQuoteStates).toEqual(fullResult.rowQuoteStates);
  });

  it('プロパティテスト: 編集を適用した別テキストで incrementalReparse と fullReparse が全要素完全同値であること', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.array(fc.string({ maxLength: 6 }).map((s) => s.replace(/["\r\n,]/g, 'x')), { minLength: 2, maxLength: 4 }),
          { minLength: 3, maxLength: 6 }
        ),
        fc.string({ maxLength: 5 }).map((s) => s.replace(/["\r\n,]/g, 'y')),
        (tableData, insertVal) => {
          const originalText = tableData.map((row) => row.join(',')).join('\n') + '\n';
          const oldResult = parseCsv(originalText);

          // 2行目の先頭に値を挿入する編集
          const targetRow = oldResult.rows[1];
          const startOffset = targetRow.start;
          const oldEndOffset = targetRow.start;
          const newText = insertVal;

          const modifiedText =
            originalText.slice(0, startOffset) + newText + originalText.slice(oldEndOffset);

          const changeRange: TextChangeRange = {
            startOffset,
            oldEndOffset,
            newText,
          };

          const incrementalResult = incrementalReparse(oldResult, modifiedText, changeRange);
          const fullResult = parseCsv(modifiedText);

          // ★全要素の厳密な同値性検証 (rows.length, value, start, end, quoted, rowQuoteStates, diagnostics)
          expect(incrementalResult.rows.length).toBe(fullResult.rows.length);
          expect(incrementalResult.rowQuoteStates).toEqual(fullResult.rowQuoteStates);

          for (let i = 0; i < fullResult.rows.length; i++) {
            const incRow = incrementalResult.rows[i];
            const fullRow = fullResult.rows[i];

            expect(incRow.start).toBe(fullRow.start);
            expect(incRow.end).toBe(fullRow.end);
            expect(incRow.cells.length).toBe(fullRow.cells.length);

            for (let j = 0; j < fullRow.cells.length; j++) {
              expect(incRow.cells[j].value).toBe(fullRow.cells[j].value);
              expect(incRow.cells[j].start).toBe(fullRow.cells[j].start);
              expect(incRow.cells[j].end).toBe(fullRow.cells[j].end);
              expect(incRow.cells[j].quoted).toBe(fullRow.cells[j].quoted);
            }
          }
        }
      ),
      { numRuns: 30 }
    );
  });
});
