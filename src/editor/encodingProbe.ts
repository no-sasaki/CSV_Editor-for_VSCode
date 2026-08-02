import * as fs from 'fs';
import * as vscode from 'vscode';
import { createTranslator, Translator } from '../shared/i18n';

export type DetectedEncoding = 'UTF-8' | 'UTF-8 with BOM' | 'UTF-16 LE' | 'UTF-16 BE' | 'CP932';
export type RawLineEnding = 'lf' | 'crlf' | 'cr' | 'none';

export interface EncodingProbeResult {
  encoding: DetectedEncoding;
  differsFromDocument: boolean;
  lineEnding: RawLineEnding;
}

function hasPrefix(bytes: Uint8Array, prefix: number[]): boolean {
  return prefix.every((value, index) => bytes[index] === value);
}

function normalizeForComparison(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n|\r/g, '\n');
}

function decode(bytes: Uint8Array, label: string): string {
  return new TextDecoder(label).decode(bytes);
}

function detectRawLineEnding(decodedBytes: string): RawLineEnding {
  for (let index = 0; index < decodedBytes.length; index++) {
    if (decodedBytes[index] === '\r') {
      return decodedBytes[index + 1] === '\n' ? 'crlf' : 'cr';
    }
    if (decodedBytes[index] === '\n') return 'lf';
  }
  return 'none';
}

/**
 * ADR-7 の順序（BOM、厳密 UTF-8、CP932）で推定する。変換や書き戻しには使わない。
 */
export function probeEncoding(bytes: Uint8Array, decodedDocumentText: string): EncodingProbeResult {
  let encoding: DetectedEncoding;
  let decoderLabel: string;

  if (hasPrefix(bytes, [0xef, 0xbb, 0xbf])) {
    encoding = 'UTF-8 with BOM';
    decoderLabel = 'utf-8';
  } else if (hasPrefix(bytes, [0xff, 0xfe])) {
    encoding = 'UTF-16 LE';
    decoderLabel = 'utf-16le';
  } else if (hasPrefix(bytes, [0xfe, 0xff])) {
    encoding = 'UTF-16 BE';
    decoderLabel = 'utf-16be';
  } else {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      encoding = 'UTF-8';
      decoderLabel = 'utf-8';
    } catch {
      encoding = 'CP932';
      decoderLabel = 'shift_jis';
    }
  }

  const decodedBytes = decode(bytes, decoderLabel);
  return {
    encoding,
    differsFromDocument: normalizeForComparison(decodedBytes) !== normalizeForComparison(decodedDocumentText),
    lineEnding: detectRawLineEnding(decodedBytes),
  };
}

/** VS Code がデコードした本文と生バイトを照合するための副作用境界。 */
export function probeFileEncoding(uri: vscode.Uri, decodedDocumentText: string): EncodingProbeResult | undefined {
  if (uri.scheme !== 'file') return undefined;
  try {
    return probeEncoding(fs.readFileSync(uri.fsPath), decodedDocumentText);
  } catch {
    return undefined;
  }
}

export function createEncodingWarningMessage(encoding: DetectedEncoding, translator: Translator = createTranslator('en')): string {
  return translator.t('encodingWarning', { encoding });
}

export function createCrSaveWarningMessage(translator: Translator = createTranslator('en')): string {
  return translator.t('crSaveWarning');
}
