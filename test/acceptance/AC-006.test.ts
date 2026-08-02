import { describe, it, expect } from 'vitest';
import { Table } from '../../src/model/Table';
import { parseCsv } from '../../src/csv/parser';
import { generateReplaceAllEditsAsync } from '../../src/search/engine';
import { SearchScope } from '../../src/shared/protocol';

describe('Acceptance Test AC-006: 正規表現置換', () => {
  it('AC-006: 日付のキャプチャグループ置換', async () => {
    const text = 'date,event\n2026-08-02,test\n';
    const table = new Table(parseCsv(text));
    
    const scope: SearchScope = { type: 'all' };
    const res = await generateReplaceAllEditsAsync(
      table,
      scope,
      {
        query: '(\\d{4})-(\\d{2})-(\\d{2})',
        isRegex: true,
        matchCase: false,
        matchCell: false
      },
      '$1/$2/$3'
    );
    
    // Editを適用して結果を確認
    let resultText = text;
    const sortedEdits = [...res.edits].sort((a, b) => b.startOffset - a.startOffset);
    for (const edit of sortedEdits) {
      resultText = resultText.substring(0, edit.startOffset) + edit.newText + resultText.substring(edit.endOffset);
    }
    
    expect(resultText).toBe('date,event\n2026/08/02,test\n');
  });
});
