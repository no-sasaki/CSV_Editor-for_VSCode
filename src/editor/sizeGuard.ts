import * as vscode from 'vscode';
import * as fs from 'fs';

export interface FileSizeCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * 20MB 上限のファイルサイズチェック (limitations.md L-1)
 */
export function checkFileSizeLimit(uri: vscode.Uri, maxSizeMb = 20): FileSizeCheckResult {
  try {
    const stat = fs.statSync(uri.fsPath);
    const maxSizeBytes = maxSizeMb * 1024 * 1024;

    if (stat.size > maxSizeBytes) {
      return {
        allowed: false,
        reason: `ファイルサイズ (${(stat.size / 1024 / 1024).toFixed(1)}MB) が上限 (${maxSizeMb}MB) を超えています。`,
      };
    }
    return { allowed: true };
  } catch (err) {
    return { allowed: true };
  }
}
