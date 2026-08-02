import { Table } from '../Table';
import { PureTextEdit, TextSourcingOperation } from './types';

export interface MoveRowsParams {
  /** 移動する連続行の表示インデックス (昇順) */
  viewRowIndices: number[];
  /** 移動先となる表示インデックス (この行の前に挿入される) */
  targetViewRowIndex: number;
}

export const moveRows: TextSourcingOperation<MoveRowsParams> = (table, params, getOriginalText) => {
  const edits: PureTextEdit[] = [];
  const { viewRowIndices, targetViewRowIndex } = params;

  if (viewRowIndices.length === 0) return edits;

  let insertOffset = 0;
  const targetRow = table.getRow(targetViewRowIndex);
  if (targetRow) {
    insertOffset = targetRow.start;
  } else {
    // target が末尾を超える場合
    const lastRow = table.getRow(table.rowCount - 1);
    insertOffset = lastRow ? lastRow.end : 0;
  }

  let textToInsert = '';

  // 1. 移動元の行テキストを収集し、削除のための Edit を作成
  // 順序を維持してテキストを組み立てるため、まずは昇順ソートしたもので収集
  const sortedIndices = Array.from(new Set(viewRowIndices)).sort((a, b) => a - b);
  
  for (const viewIndex of sortedIndices) {
    const row = table.getRow(viewIndex);
    if (!row) continue;
    
    textToInsert += getOriginalText(row.start, row.end);
    
    // 削除 Edit
    edits.push({
      startOffset: row.start,
      endOffset: row.end,
      newText: '',
    });
  }
  
  // 2. 挿入先への Edit を追加
  // 重複・順序に気をつける。削除対象と挿入先が被らないようにする
  edits.push({
    startOffset: insertOffset,
    endOffset: insertOffset,
    newText: textToInsert,
  });

  return edits;
};
