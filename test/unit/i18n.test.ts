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

  it('CSV-PERF-005 / CSV-FMT-022 / CSV-FMT-031: 制限事項の日本語案内文と辞書を一致させる', () => {
    const japanese = createTranslator('ja');
    expect(japanese.t('fileTooLarge', { size: '25.0', limit: 20 }))
      .toBe('このファイルは 25.0 MB あり、本エディタの上限 20MB を超えています。\nテキストエディタで開くか、分割してからお試しください。');
    expect(japanese.t('encodingWarning', { encoding: 'CP932' }))
      .toBe('このファイルは CP932 と推定されますが、現在の表示と一致しません。編集前に「エンコード付きで再度開く」を実行してください。');
    expect(japanese.t('crSaveWarning'))
      .toBe('このファイルは CR 単独改行です。保存すると改行コードが LF または CRLF に変わります。');
  });
});
