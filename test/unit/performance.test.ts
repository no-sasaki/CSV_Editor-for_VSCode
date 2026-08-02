import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { parseCsv } from '../../src/csv/parser';

describe('Performance Tests', () => {
  it('20MB の CSV を 3秒以内にパースできる', () => {
    const scratchPath = '/home/popos/scratch/test_20MB.csv';
    let text = '';
    if (fs.existsSync(scratchPath)) {
      text = fs.readFileSync(scratchPath, 'utf-8');
    } else {
      // フォールバック生成 (約 20MB)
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

    console.log(`[Performance] Parsed ${text.length} chars (${(text.length / 1024 / 1024).toFixed(2)} MB), ${result.rows.length} rows in ${duration} ms`);
    expect(duration).toBeLessThan(3000);
    expect(result.rows.length).toBeGreaterThan(10000);
  });
});
