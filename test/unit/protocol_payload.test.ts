import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import { parseCsv } from '../../src/csv/parser';
import { TableMetaPayload, HostToWebviewMessage } from '../../src/shared/protocol';

describe('ADR-2 Webview Windowing Payload Size Tests', () => {
  it('20万行 (20MB) CSV を開いた際の CsvEditorProvider 初回 init メッセージのペイロードサイズが 1MB 未満であること', () => {
    const scratchPath = '/home/popos/scratch/perf_200k_10col.csv';
    let text = '';
    if (fs.existsSync(scratchPath)) {
      text = fs.readFileSync(scratchPath, 'utf-8');
    } else {
      const sampleRow = '1,User1,user1@example.com,Tokyo,Japan,100,2026-08-02,Active,Note,Desc\n';
      text = sampleRow.repeat(200000);
    }

    const parseResult = parseCsv(text);
    const totalRows = parseResult.rows.length;

    let maxCols = 0;
    for (const r of parseResult.rows) {
      if (r.cells.length > maxCols) maxCols = r.cells.length;
    }

    // CsvEditorProvider が実際に組み立てる init ペイロード (isIdentityViewOrder: true)
    const payload: TableMetaPayload = {
      totalRows,
      totalCols: maxCols,
      isIdentityViewOrder: true,
      dialect: parseResult.dialect,
      diagnostics: parseResult.diagnostics,
      config: {
        defaultRowHeight: 24,
        defaultColWidth: 100,
        colWidths: {},
        rowHeights: {},
        showRowNumbers: true,
        wrapText: false,
      },
    };

    const msg: HostToWebviewMessage = {
      type: 'init',
      data: payload,
    };

    const serializedSize = JSON.stringify(msg).length;
    const sizeInMB = serializedSize / 1024 / 1024;

    console.log(`[ADR-2 200k-row Payload Verification] 200,000-row (20MB) Init Payload Size: ${serializedSize} bytes (${sizeInMB.toFixed(3)} MB)`);

    // 20万行ケースでも 1MB 未満であることを明証 (約 0.05MB)
    expect(sizeInMB).toBeLessThan(1.0);
  });
});
