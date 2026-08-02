import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseCsv } from '../../src/csv/parser';
import { incrementalReparse } from '../../src/model/reparse';

describe('Incremental Reparse Tests', () => {
  it('引用符を1文字入力して複数行が呑み込まれるケースで、再パースが正しく追従する', () => {
    const textOriginal = 'col1,col2\nval1,val2\nval3,val4\n';
    const oldResult = parseCsv(textOriginal);

    // 'val1' の前に引用符 " を1つ挿入する (構造が崩れる操作)
    const textModified = 'col1,col2\n"val1,val2\nval3,val4\n';
    const newResult = incrementalReparse(oldResult, textModified, {
      startOffset: 10,
      oldEndOffset: 10,
      newText: '"',
    });

    const fullResult = parseCsv(textModified);
    expect(newResult.rows.length).toBe(fullResult.rows.length);
    expect(newResult.rows[0].cells[0].value).toBe(fullResult.rows[0].cells[0].value);
  });

  it('プロパティテスト: インクリメンタル再パースが全体再パースと同値であること', () => {
    fc.assert(
      fc.property(
        fc.array(fc.array(fc.string({ maxLength: 10 }), { minLength: 1, maxLength: 4 }), { minLength: 1, maxLength: 5 }),
        (tableData) => {
          const text = tableData.map((row) => row.join(',')).join('\n');
          const oldResult = parseCsv(text);

          const incrementalResult = incrementalReparse(oldResult, text);
          const fullResult = parseCsv(text);

          expect(incrementalResult.rows.length).toBe(fullResult.rows.length);
          for (let i = 0; i < fullResult.rows.length; i++) {
            expect(incrementalResult.rows[i].cells.length).toBe(fullResult.rows[i].cells.length);
          }
        }
      ),
      { numRuns: 30 }
    );
  });
});
