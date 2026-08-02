import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import { parseCsv } from '../../src/csv/parser';
import { getAbsoluteCellStart, getAbsoluteCellEnd } from '../../src/csv/offsets';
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

  it('20MB の CSV で1セル分の編集を再パースする時間が 50ms 未満であること (M1 完了条件 / M2-0 目標 15ms 未満)', () => {
    const scratchPath = '/home/popos/scratch/test_20MB.csv';
    if (!fs.existsSync(scratchPath)) return;

    const originalText = fs.readFileSync(scratchPath, 'utf-8');
    const oldResult = parseCsv(originalText);

    const targetRowIdx = Math.floor(oldResult.rows.length / 2);
    const targetRow = oldResult.rows[targetRowIdx];
    const targetCell = targetRow.cells[0];

    const absStart = getAbsoluteCellStart(targetRow, targetCell);
    const absEnd = getAbsoluteCellEnd(targetRow, targetCell);

    const changeRange: TextChangeRange = {
      startOffset: absStart,
      oldEndOffset: absEnd,
      newText: '99999',
    };

    const modifiedText =
      originalText.slice(0, absStart) + '99999' + originalText.slice(absEnd);

    const start = Date.now();
    const incResult = incrementalReparse(oldResult, modifiedText, changeRange);
    const duration = Date.now() - start;

    console.log(`[Performance Incremental Reparse] 20MB single-cell edit reparse took ${duration} ms (limit < 50ms, M2-0 target < 15ms)`);

    // 合意数値: 50ms 未満
    expect(duration).toBeLessThan(50);
    expect(incResult.rows.length).toBe(oldResult.rows.length);
    expect(incResult.rows[targetRowIdx].cells[0].value).toBe('99999');
  });
});
