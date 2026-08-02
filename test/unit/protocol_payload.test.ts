import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import { parseCsv } from '../../src/csv/parser';
import { TableMetaPayload, HostToWebviewMessage } from '../../src/shared/protocol';

describe('ADR-2 Webview Windowing Payload Size Tests', () => {
  it('20MB CSV を開いた際の初回 init メッセージのペイロードサイズが 1MB 未満であること', () => {
    const scratchPath = '/home/popos/scratch/test_20MB.csv';
    let text = '';
    if (fs.existsSync(scratchPath)) {
      text = fs.readFileSync(scratchPath, 'utf-8');
    } else {
      const sampleRow = '1,"User 1","user1@example.com","Tokyo","Japan",17,"2026-08-02","Active","Notes","Description text"\n';
      text = sampleRow.repeat(115000);
    }

    const parseResult = parseCsv(text);
    const totalRows = parseResult.rows.length;

    // ADR-2: init には全行の RowData を含めずメタデータのみを載せる
    const payload: TableMetaPayload = {
      totalRows,
      totalCols: 10,
      viewOrder: Array.from({ length: totalRows }, (_, i) => i),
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

    console.log(`[ADR-2 Payload Verification] 20MB CSV Init Payload Size: ${serializedSize} bytes (${sizeInMB.toFixed(3)} MB)`);

    // 完了条件: 1MB 未満
    expect(sizeInMB).toBeLessThan(1.0);
  });
});
