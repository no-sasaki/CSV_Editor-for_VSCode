import * as vm from 'vm';

export interface BatchRegexResult {
  matches: { arrayIndex: number; matchIndex: number; matches: string[] }[];
  error?: string;
}

export function executeRegexBatchSafe(
  pattern: string,
  flags: string,
  texts: string[],
  timeoutMs = 100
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
  } catch (error: any) {
    if (error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
      return { matches: [], error: `正規表現の処理がタイムアウト（${timeoutMs}ms）しました。パターンの見直しをお願いします。` };
    }
    return { matches: [], error: '正規表現の実行エラー: ' + error.message };
  }
}
