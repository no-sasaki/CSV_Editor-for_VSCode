import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import { parseCsv } from '../../src/csv/parser';
import { buildMetaPayload, buildTableMetaPayload } from '../../src/editor/payloadBuilder';
import { HostToWebviewMessage, GridConfig } from '../../src/shared/protocol';
import { Table } from '../../src/model/Table';

describe('ADR-2 Webview Windowing Payload Size Tests', () => {
  it('20万行 (20MB) CSV を開いた際の CsvEditorProvider.buildMetaPayload 初回 init メッセージのペイロードサイズが 1MB 未満であること', () => {
    const scratchPath = '/home/popos/scratch/perf_200k_10col.csv';
    let text = '';
    if (fs.existsSync(scratchPath)) {
      text = fs.readFileSync(scratchPath, 'utf-8');
    } else {
      const sampleRow = '1,User1,user1@example.com,Tokyo,Japan,100,2026-08-02,Active,Note,Desc\n';
      text = sampleRow.repeat(200000);
    }

    const parseResult = parseCsv(text);

    const defaultConfig: GridConfig = {
      defaultRowHeight: 24,
      defaultColWidth: 100,
      colWidths: {},
      rowHeights: {},
      showRowNumbers: true,
      wrapText: false,
    };

    // 指摘2: プロバイダーが使用する実コード buildMetaPayload を直接呼び出して検証
    const payload = buildMetaPayload(parseResult, defaultConfig);

    const msg: HostToWebviewMessage = {
      type: 'init',
      data: payload,
    };

    const serializedSize = JSON.stringify(msg).length;
    const sizeInMB = serializedSize / 1024 / 1024;

    console.log(`[ADR-2 200k-row Payload Verification] 200,000-row (20MB) Init Payload Size: ${serializedSize} bytes (${sizeInMB.toFixed(3)} MB)`);

    expect(sizeInMB).toBeLessThan(1.0);
  });
});

describe('ADR-6 表示順ペイロード', () => {
  it('CSV-SORT-001: 非恒等の viewOrder を Webview に明示送信する', () => {
    const table = new Table(parseCsv('id\n2\n1\n'));
    table.setViewOrder([0, 2, 1]);
    const config: GridConfig = { defaultRowHeight: 24, defaultColWidth: 100, colWidths: {}, rowHeights: {}, showRowNumbers: true, wrapText: false };

    const payload = buildTableMetaPayload(table, config);

    expect(payload.isIdentityViewOrder).toBe(false);
    expect(payload.viewOrder).toEqual([0, 2, 1]);
    expect(payload.totalRows).toBe(3);
  });
});
