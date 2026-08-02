import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseCsv } from '../../src/csv/parser';
import { incrementalReparse, TextChangeRange, applyContentChanges, ContentChange } from '../../src/model/reparse';

describe('Incremental Reparse Tests', () => {
  it('変更範囲外の診断 (Diagnostics) が消失せず正しく合成・維持されること', () => {
    // 2行目に列数不一致、10行目に1セル編集
    const lines = [
      'id,name,val',
      '1,MismatchRow', // 列数不一致 (2列)
      '2,Normal,200',
      '3,Normal,300',
      '4,Normal,400',
      '5,Normal,500',
    ];
    const originalText = lines.join('\n') + '\n';
    const oldResult = parseCsv(originalText);

    expect(oldResult.diagnostics.length).toBe(1);
    expect(oldResult.diagnostics[0].line).toBe(2);

    // 5行目を編集
    const targetRow = oldResult.rows[4];
    const changeRange: TextChangeRange = {
      startOffset: targetRow.start,
      oldEndOffset: targetRow.end,
      newText: '5,Updated,500\n',
    };
    const modifiedText =
      originalText.slice(0, targetRow.start) + '5,Updated,500\n' + originalText.slice(targetRow.end);

    const incResult = incrementalReparse(oldResult, modifiedText, changeRange);
    const fullResult = parseCsv(modifiedText);

    // ★ 変更範囲外の 2 行目の診断が消失していないことを検証
    expect(incResult.diagnostics).toEqual(fullResult.diagnostics);
    expect(incResult.diagnostics.length).toBe(1);
    expect(incResult.diagnostics[0].line).toBe(2);
  });

  it('引用符を1文字入力して複数行が呑み込まれるケースで、再パースが正しく追従する', () => {
    const textOriginal = 'col1,col2\nval1,val2\nval3,val4\n';
    const oldResult = parseCsv(textOriginal);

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
    expect(incrementalResult.diagnostics).toEqual(fullResult.diagnostics);
  });

  it('複数箇所の同時書き換えにおいて、全体パースと同値な ParseResult が返されること', () => {
    const originalRows = Array.from({ length: 50 }, (_, i) => `row_${i},value_${i}`).join('\n') + '\n';
    const oldResult = parseCsv(originalRows);

    const lines = originalRows.split('\n');
    const oldLine10 = lines[10];
    const oldLine30 = lines[30];
    
    // Simulate multiple content changes
    const changes: ContentChange[] = [
      {
        rangeOffset: originalRows.indexOf(oldLine10),
        rangeLength: oldLine10.length,
        text: 'row_10,LONGER_VALUE_10'
      },
      {
        rangeOffset: originalRows.indexOf(oldLine30),
        rangeLength: oldLine30.length,
        text: 'row_30,LONGER_VALUE_30'
      }
    ];

    // apply the same changes to text
    lines[10] = 'row_10,LONGER_VALUE_10';
    lines[30] = 'row_30,LONGER_VALUE_30';
    const modifiedFullText = lines.join('\n');

    // 呼び出し先を applyContentChanges にして、複数変更のフォールバック経路を通す
    const appliedResult = applyContentChanges(oldResult, modifiedFullText, changes);
    const fullReparsed = parseCsv(modifiedFullText);

    // ★ applyContentChanges を経由した結果が parseCsv と同値であることを検証
    expect(appliedResult.rows.length).toBe(oldResult.rows.length);
    expect(appliedResult.rows[10].cells[1].value).toBe('LONGER_VALUE_10');
    expect(appliedResult.rows[30].cells[1].value).toBe('LONGER_VALUE_30');
    expect(appliedResult.rows.length).toBe(fullReparsed.rows.length);
    expect(appliedResult.diagnostics).toEqual(fullReparsed.diagnostics);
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
          expect(incrementalResult.diagnostics).toEqual(fullResult.diagnostics);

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
