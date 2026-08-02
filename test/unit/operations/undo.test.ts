import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { Table } from '../../../src/model/Table';
import { parseCsv } from '../../../src/csv/parser';
import { PureTextEdit } from '../../../src/model/operations/types';
import { editCells } from '../../../src/model/operations/editCells';
import { clearCells } from '../../../src/model/operations/clearCells';
import { insertRows } from '../../../src/model/operations/insertRows';
import { deleteRows } from '../../../src/model/operations/deleteRows';
import { moveRows } from '../../../src/model/operations/moveRows';
import { insertCols } from '../../../src/model/operations/insertCols';
import { deleteCols } from '../../../src/model/operations/deleteCols';
import { moveCols } from '../../../src/model/operations/moveCols';
import { paste } from '../../../src/model/operations/paste';

// テキストに対して PureTextEdit の配列を同時適用し、結果のテキストと、それを元に戻すための逆Editを返す
function applyEditsAndCreateInverse(text: string, edits: PureTextEdit[]): { newText: string; inverseEdits: PureTextEdit[] } {
  if (edits.length === 0) return { newText: text, inverseEdits: [] };

  // 昇順ソートしてオフセットシフトを追跡しながら適用する
  const sortedEdits = [...edits].sort((a, b) => {
    if (a.startOffset !== b.startOffset) {
      return a.startOffset - b.startOffset;
    }
    // 同じ startOffset の場合、純粋な挿入 (end - start === 0) を先に処理する
    return (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset);
  });
  
  let newText = text;
  const inverseEdits: PureTextEdit[] = [];
  let offsetShift = 0;

  for (const edit of sortedEdits) {
    const start = edit.startOffset + offsetShift;
    const end = edit.endOffset + offsetShift;
    
    const originalSubstring = newText.substring(start, end);
    newText = newText.substring(0, start) + edit.newText + newText.substring(end);
    
    // 逆 Edit: 新しいテキストの位置を元のテキストで置き換える
    // この逆 Edit の startOffset は、適用直後の newText における絶対位置
    // undo 時も最初から（初期テキストの視点で）適用するため、逆 Edit は適用前のオフセット（元の startOffset）
    // ではなく、undo対象テキスト（＝適用後テキスト）に対する元々のオフセット位置として記録する。
    // そのためには startOffset は shift 適用前の start を使ってはいけない。
    // applyEditsAndCreateInverse は「引数の edits は入力 text に対する絶対オフセット」を期待する。
    // つまり記録する逆 Edit の startOffset は、編集後テキストの絶対オフセットに直さなければならない。
    // それは単に `start` そのものである。なぜなら最終的なテキストにおいても、
    // 前方の編集によるシフト量は undo 対象テキストにもそのまま含まれているから。
    inverseEdits.push({
      startOffset: start,
      endOffset: start + edit.newText.length,
      newText: originalSubstring
    });
    
    offsetShift += edit.newText.length - (edit.endOffset - edit.startOffset);
  }

  return { newText, inverseEdits };
}

describe('Undo Property Tests', () => {
  it('全ての編集操作が Undo で完全に元へ戻る (ランダム操作列 → 全 Undo → 初期テキストと一致)', () => {
    // 適当な初期 CSV を生成
    const initialText = 'A,B,C\n1,2,3\n4,5,6\n';
    
    // ランダム操作を生成するジェネレータ
    const operationArbitrary = fc.oneof(
      // editCells
      fc.record({
        type: fc.constant('editCells'),
        params: fc.uniqueArray(fc.record({
          viewRowIndex: fc.integer({ min: 0, max: 2 }),
          colIndex: fc.integer({ min: 0, max: 2 }),
          newValue: fc.string({ maxLength: 5 })
        }), { maxLength: 3, selector: (r) => `${r.viewRowIndex},${r.colIndex}` })
      }),
      // clearCells
      fc.record({
        type: fc.constant('clearCells'),
        params: fc.uniqueArray(fc.record({
          viewRowIndex: fc.integer({ min: 0, max: 2 }),
          colIndex: fc.integer({ min: 0, max: 2 })
        }), { maxLength: 3, selector: (r) => `${r.viewRowIndex},${r.colIndex}` })
      }),
      // insertRows
      fc.record({
        type: fc.constant('insertRows'),
        params: fc.record({
          viewRowIndex: fc.integer({ min: 0, max: 2 }),
          position: fc.constantFrom<'above', 'below'>('above', 'below'),
          count: fc.integer({ min: 1, max: 2 })
        })
      }),
      // deleteRows
      fc.record({
        type: fc.constant('deleteRows'),
        params: fc.record({
          viewRowIndices: fc.uniqueArray(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 2 })
        })
      }),
      // moveRows
      fc.record({
        type: fc.constant('moveRows'),
        params: fc.record({
          viewRowIndices: fc.uniqueArray(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 2 }),
          targetViewRowIndex: fc.integer({ min: 0, max: 3 })
        })
      }),
      // insertCols
      fc.record({
        type: fc.constant('insertCols'),
        params: fc.record({
          colIndex: fc.integer({ min: 0, max: 2 }),
          position: fc.constantFrom<'left', 'right'>('left', 'right'),
          count: fc.integer({ min: 1, max: 2 })
        })
      }),
      // deleteCols
      fc.record({
        type: fc.constant('deleteCols'),
        params: fc.record({
          colIndices: fc.uniqueArray(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 2 })
        })
      }),
      // moveCols
      fc.record({
        type: fc.constant('moveCols'),
        params: fc.record({
          colIndices: fc.uniqueArray(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 2 }),
          targetColIndex: fc.integer({ min: 0, max: 3 })
        })
      }),
      // paste
      fc.record({
        type: fc.constant('paste'),
        params: fc.record({
          startViewRowIndex: fc.integer({ min: 0, max: 2 }),
          startColIndex: fc.integer({ min: 0, max: 2 }),
          pasteData: fc.array(fc.array(fc.string({ maxLength: 3 }), { minLength: 1, maxLength: 2 }), { minLength: 1, maxLength: 2 }),
          expandRowsAndCols: fc.constant(true)
        })
      })
    );

    fc.assert(
      fc.property(fc.array(operationArbitrary, { minLength: 1, maxLength: 5 }), (ops) => {
        let currentText = initialText;
        const allInverseEdits: PureTextEdit[][] = [];
        
        for (const op of ops) {
          const table = new Table(parseCsv(currentText));
          const getOriginalText = (start: number, end: number) => currentText.substring(start, end);
          
          let edits: PureTextEdit[] = [];
          switch (op.type) {
            case 'editCells': edits = editCells(table, op.params); break;
            case 'clearCells': edits = clearCells(table, op.params); break;
            case 'insertRows': edits = insertRows(table, op.params); break;
            case 'deleteRows': edits = deleteRows(table, op.params); break;
            case 'moveRows': edits = moveRows(table, op.params, getOriginalText); break;
            case 'insertCols': edits = insertCols(table, op.params); break;
            case 'deleteCols': edits = deleteCols(table, op.params); break;
            case 'moveCols': edits = moveCols(table, op.params, getOriginalText); break;
            case 'paste': edits = paste(table, op.params); break;
          }
          
          const { newText, inverseEdits } = applyEditsAndCreateInverse(currentText, edits);
          currentText = newText;
          allInverseEdits.push(inverseEdits);
        }
        
        // 全操作を逆順に Undo する
        let undoText = currentText;
        for (let i = allInverseEdits.length - 1; i >= 0; i--) {
          const inverseEdits = allInverseEdits[i];
          const result = applyEditsAndCreateInverse(undoText, inverseEdits);
          undoText = result.newText;
        }
        
        expect(undoText).toBe(initialText);
      }),
      { numRuns: 100 }
    );
  });
});
