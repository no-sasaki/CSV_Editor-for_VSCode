import { Table } from '../Table';
import { PureTextEdit, Operation } from './types';

export interface DeleteRowsParams {
  viewRowIndices: number[];
}

export const deleteRows: Operation<DeleteRowsParams> = (table, params) => {
  const edits: PureTextEdit[] = [];
  
  // 重複排除と降順ソート（テキスト後方から削除することでオフセットズレを防ぐためだが、
  // VS Code の TextEdit / WorkspaceEdit は同時に適用されるため順序は本来自由。
  // ただし重ならないように正確な範囲を指定する必要がある）
  const uniqueIndices = Array.from(new Set(params.viewRowIndices)).sort((a, b) => b - a);
  
  for (const viewIndex of uniqueIndices) {
    const row = table.getRow(viewIndex);
    if (!row) continue;

    // 行全体を削除するため、start から end までを空文字列で置換する
    // 行末の改行 (lineEnding) も削除される
    edits.push({
      startOffset: row.start,
      endOffset: row.end,
      newText: '',
    });
  }

  return edits;
};
