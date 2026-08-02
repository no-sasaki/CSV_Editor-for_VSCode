import { describe, it, expect } from 'vitest';
import { Table } from '../../src/model/Table';
import { parseCsv } from '../../src/csv/parser';
import { editCells } from '../../src/model/operations/editCells';

describe('Acceptance Test AC-010: 一括置換の取り消し', () => {
  it('AC-010: 一括置換で100セルを変更する操作が、単一の配列（1つの WorkspaceEdit 相当）として返され、1回で取り消せる構造になっていること', () => {
    // 100セルを持つデータを作成
    let text = '';
    for (let i = 0; i < 10; i++) {
      const row = Array(10).fill('A').join(',');
      text += row + '\n';
    }
    
    const table = new Table(parseCsv(text));
    
    // 前提: 100セルの置換パラメーターを生成する
    const params = [];
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        params.push({ viewRowIndex: r, colIndex: c, newValue: 'B' });
      }
    }
    
    // 操作: editCells に一括で渡す
    const edits = editCells(table, params);
    
    // 結果: 100セル分の Edit が要素数 100 の単一の配列として返る。
    // ホスト側ではこれを1つの WorkspaceEdit に詰め込んで applyEdit するため、
    // VS Code の Undo スタックには「1回の操作」として積まれ、元に戻すを1回実行すればすべて戻る。
    expect(edits.length).toBe(100);
    
    // 内容が全て B への変更であることを確認
    for (const edit of edits) {
      expect(edit.newText).toBe('B');
      expect(text.substring(edit.startOffset, edit.endOffset)).toBe('A');
    }
  });
});
