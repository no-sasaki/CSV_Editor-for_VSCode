import * as vscode from 'vscode';

export interface ErrorLogDetails {
  category: string;
  row?: number;
  column?: number;
  error?: unknown;
}

/**
 * CSV-ERR-004: エラー本文にはセル値を渡さず、調査に必要な種別と位置だけを残す。
 */
export function formatSafeErrorLog(details: ErrorLogDetails): string {
  const errorName = details.error instanceof Error ? details.error.name : 'UnknownError';
  const position = [
    details.row === undefined ? undefined : `行=${details.row}`,
    details.column === undefined ? undefined : `列=${details.column}`,
  ].filter((value): value is string => value !== undefined).join(' ');
  return `CSV Editor エラー 種別=${details.category} 例外=${errorName}${position === '' ? '' : ` ${position}`}`;
}

export class SafeLogger {
  public constructor(private readonly output: vscode.OutputChannel) {}

  public error(details: ErrorLogDetails): void {
    this.output.appendLine(formatSafeErrorLog(details));
  }
}
