import * as vscode from 'vscode';
import * as fs from 'fs';
import { createTranslator, Translator } from '../shared/i18n';

export interface FileSizeCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * ファイルを開く前に判定できるよう、バイト数だけを受け取る純粋なサイズ上限チェック。
 */
export function checkFileSizeBytes(sizeBytes: number, maxSizeMb = 20, translator: Translator = createTranslator('en')): FileSizeCheckResult {
  const maxSizeBytes = maxSizeMb * 1024 * 1024;
  if (sizeBytes > maxSizeBytes) {
    return {
      allowed: false,
      reason: translator.t('fileTooLarge', { size: (sizeBytes / 1024 / 1024).toFixed(1), limit: maxSizeMb }),
    };
  }
  return { allowed: true };
}

/**
 * 20MB 上限のファイルサイズチェック (limitations.md L-1)
 */
export function checkFileSizeLimit(uri: vscode.Uri, maxSizeMb = 20, translator: Translator = createTranslator('en')): FileSizeCheckResult {
  try {
    const stat = fs.statSync(uri.fsPath);
    return checkFileSizeBytes(stat.size, maxSizeMb, translator);
  } catch {
    // 仮想ドキュメントにはファイルサイズがないため、VS Code に読み込みを委ねる。
    return { allowed: true };
  }
}

/** サイズ拒否時にパースへ進まないことを保証する初期化境界。 */
export function parseIfAllowed<T>(sizeCheck: FileSizeCheckResult, parse: () => T): T | undefined {
  return sizeCheck.allowed ? parse() : undefined;
}
