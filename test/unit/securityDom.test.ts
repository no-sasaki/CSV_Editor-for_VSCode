import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const webviewRoot = path.resolve(__dirname, '../../src/webview');

function listTypeScriptFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listTypeScriptFiles(entryPath);
    return entry.name.endsWith('.ts') ? [entryPath] : [];
  });
}

describe('DOM 表示経路の監査', () => {
  it('CSV-SEC-002: Webview はセル値を innerHTML 等の HTML 解釈 API に渡さない', () => {
    const unsafeAssignments = listTypeScriptFiles(webviewRoot).flatMap((filePath) => {
      const source = fs.readFileSync(filePath, 'utf-8');
      return source.split('\n').flatMap((line, index) => {
        const isSafeClear = /^\s*[^/]*\.innerHTML\s*=\s*'';\s*$/.test(line);
        return /\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(line) && !isSafeClear
          ? [`${path.relative(webviewRoot, filePath)}:${index + 1}`]
          : [];
      });
    });

    expect(unsafeAssignments).toEqual([]);
  });
});
