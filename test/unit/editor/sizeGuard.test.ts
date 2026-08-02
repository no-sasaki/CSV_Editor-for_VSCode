import { describe, it, expect } from 'vitest';
import { checkFileSizeBytes, parseIfAllowed } from '../../../src/editor/sizeGuard';
import { createTranslator } from '../../../src/shared/i18n';

describe('Size Guard (limitations.md L-1)', () => {
  it('CSV-PERF-005: 25MB のファイルをパース前に拒否し、案内文を返す', () => {
    const result = checkFileSizeBytes(25 * 1024 * 1024, 20);
    
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('This file is 25.0 MB');
    expect(result.reason).toContain('Open it in the text editor');

    const japanese = checkFileSizeBytes(25 * 1024 * 1024, 20, createTranslator('ja'));
    expect(japanese.reason).toContain('このファイルは 25.0 MB あり、本エディタの上限 20MB を超えています。');
  });

  it('CSV-PERF-005: 上限ちょうどの 20MB は許可する', () => {
    expect(checkFileSizeBytes(20 * 1024 * 1024).allowed).toBe(true);
  });

  it('CSV-PERF-005: 拒否したファイルではパース関数を呼ばない', () => {
    let parseCalled = false;
    const parsed = parseIfAllowed(checkFileSizeBytes(25 * 1024 * 1024), () => {
      parseCalled = true;
      return 'parsed';
    });

    expect(parsed).toBeUndefined();
    expect(parseCalled).toBe(false);
  });
});
