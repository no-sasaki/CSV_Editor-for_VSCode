import { describe, expect, it } from 'vitest';
import { createTranslator, resolveLocale } from '../../src/shared/i18n';

describe('i18n', () => {
  it('VS Code の ja 系ロケールは日本語を選び、それ以外は英語を既定にする', () => {
    expect(resolveLocale('ja')).toBe('ja');
    expect(resolveLocale('ja-JP')).toBe('ja');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
    expect(createTranslator('en').t('reopenWithEncoding')).toBe('Reopen with Encoding');
    expect(createTranslator('ja').t('reopenWithEncoding')).toBe('エンコード付きで再度開く');
  });
});
