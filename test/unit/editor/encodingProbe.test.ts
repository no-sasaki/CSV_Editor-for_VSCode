import { describe, expect, it } from 'vitest';
import { createEncodingWarningMessage, probeEncoding } from '../../../src/editor/encodingProbe';
import { createTranslator } from '../../../src/shared/i18n';

describe('Encoding Probe (limitations.md L-2 / ADR-7)', () => {
  it('CSV-FMT-031: BOM 付き UTF-16 LE を検出し、VS Code の表示と一致すれば警告しない', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x0d, 0x00, 0x0a, 0x00]);
    const result = probeEncoding(bytes, 'A\n');

    expect(result).toEqual({ encoding: 'UTF-16 LE', differsFromDocument: false, lineEnding: 'crlf' });
  });

  it('CSV-FMT-031: 不正 UTF-8 の CP932 を検出し、文字化けした本文との差異を警告対象にする', () => {
    const cp932Bytes = new Uint8Array([0x82, 0xa0, 0x2c, 0x82, 0xa2, 0x0a]);
    const result = probeEncoding(cp932Bytes, '��,��\n');

    expect(result.encoding).toBe('CP932');
    expect(result.differsFromDocument).toBe(true);
    expect(createEncodingWarningMessage(result.encoding)).toContain('Reopen with Encoding');
    expect(createEncodingWarningMessage(result.encoding, createTranslator('ja'))).toContain('エンコード付きで再度開く');
  });

  it('CSV-FMT-022: 生バイトが CR 単独改行であることを検出する', () => {
    const result = probeEncoding(new TextEncoder().encode('a,b\rc,d\r'), 'a,b\nc,d\n');

    expect(result.lineEnding).toBe('cr');
    expect(result.differsFromDocument).toBe(false);
  });
});
