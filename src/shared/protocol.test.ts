import { describe, it, expect } from 'vitest';
import { HostToWebviewMessage } from './protocol';

describe('Protocol Type Tests', () => {
  it('HostToWebviewMessage init の型構造が正しく生成できること', () => {
    const msg: HostToWebviewMessage = {
      type: 'init',
      data: {
        rows: [],
        viewOrder: [],
        dialect: {
          delimiter: ',',
          quoteChar: '"',
          escapeChar: '"',
          lineEnding: '\n',
          hasHeader: false,
        },
        diagnostics: [],
        config: {
          defaultRowHeight: 24,
          defaultColWidth: 100,
          colWidths: {},
          showRowNumbers: true,
          wrapText: false,
        },
      },
    };

    expect(msg.type).toBe('init');
    expect(msg.data.dialect.delimiter).toBe(',');
  });
});
