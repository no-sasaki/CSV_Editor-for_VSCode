import * as vm from 'vm';
import { createTranslator, Translator } from '../shared/i18n';

export interface BatchRegexResult {
  matches: { arrayIndex: number; matchIndex: number; matches: string[] }[];
  error?: string;
}

export function executeRegexBatchSafe(
  pattern: string,
  flags: string,
  texts: string[],
  timeoutMs = 100,
  translator: Translator = createTranslator('en')
): BatchRegexResult {
  const ctx = vm.createContext({ texts, result: { matches: [] } });
  
  // Script checks all texts and stores matches
  const code = `
    const r = new RegExp(${JSON.stringify(pattern)}, ${JSON.stringify(flags)});
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      let match;
      if (r.global) {
        let lastIndex = 0;
        while ((match = r.exec(text)) !== null) {
          result.matches.push({ arrayIndex: i, matchIndex: match.index, matches: [...match] });
          if (match[0] === '') r.lastIndex++; // prevent infinite loop
        }
      } else {
        match = r.exec(text);
        if (match !== null) {
          result.matches.push({ arrayIndex: i, matchIndex: match.index, matches: [...match] });
        }
      }
    }
  `;

  try {
    vm.runInContext(code, ctx, { timeout: timeoutMs });
    return { matches: ctx.result.matches };
  } catch (error: unknown) {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined;
    if (code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
      return { matches: [], error: translator.t('regexTimeout', { timeout: timeoutMs }) };
    }
    const reason = error instanceof Error ? error.message : translator.t('unknownError');
    return { matches: [], error: translator.t('regexExecutionError', { reason }) };
  }
}
