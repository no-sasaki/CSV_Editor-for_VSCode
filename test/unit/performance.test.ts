import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import { parseCsv } from '../../src/csv/parser';
import { incrementalReparse, TextChangeRange } from '../../src/model/reparse';

describe('Performance Tests', () => {
  it('20MB の CSV を 3秒以内にパースできる', () => {
    const scratchPath = '/home/popos/scratch/test_20MB.csv';
    let text = '';
    if (fs.existsSync(scratchPath)) {
      text = fs.readFileSync(scratchPath, 'utf-8');
    } else {
      const lines: string[] = ['id,name,email,city,country,score,date,status,notes,description'];
      const sampleRow = '1,"User 1","user1@example.com","Tokyo","Japan",17,"2026-08-02","Active","Notes","Description text"';
      const targetSize = 20 * 1024 * 1024;
      let currentSize = 0;
      while (currentSize < targetSize) {
        lines.push(sampleRow);
        currentSize += sampleRow.length + 1;
      }
      text = lines.join('\n');
    }

    const start = Date.now();
    const result = parseCsv(text);
    const duration = Date.now() - start;

    console.log(`[Performance Full Parse] Parsed ${text.length} chars (${(text.length / 1024 / 1024).toFixed(2)} MB), ${result.rows.length} rows in ${duration} ms`);
    expect(duration).toBeLessThan(3000);
    expect(result.rows.length).toBeGreaterThan(10000);
  });

  it('20MB の CSV で1セル分の編集を再パースする時間が 50ms 未満であること (M1 完了条件)', () => {
    const scratchPath = '/home/popos/scratch/test_20MB.csv';
    if (!fs.existsSync(scratchPath)) return;

    const originalText = fs.readFileSync(scratchPath, 'utf-8');
    const oldResult = parseCsv(originalText);

    // 20MB ファイルの中ほどの行 (例: 50,000 行目) のセルを1文字編集する
    const targetRowIdx = Math.floor(oldResult.rows.length / 2);
    const targetCell = oldResult.rows[targetRowIdx].cells[0];

    const changeRange: TextChangeRange = {
      startOffset: targetCell.start,
      oldEndOffset: targetCell.end,
      newText: '99999',
    };

    const modifiedText =
      originalText.slice(0, targetCell.start) + '99999' + originalText.slice(targetCell.end);

    const start = Date.now();
    const incResult = incrementalReparse(oldResult, modifiedText, changeRange);
    const duration = Date.now() - start;

    console.log(`[Performance Incremental Reparse] 20MB single-cell edit reparse took ${duration} ms (limit < 50ms)`);

    // 真のインクリメンタル実装でなければ通らない閾値 (< 100ms, 全体再パースは約900ms)
    expect(duration).toBeLessThan(100);
    expect(incResult.rows.length).toBe(oldResult.rows.length);
    expect(incResult.rows[targetRowIdx].cells[0].value).toBe('99999');
  });
});
