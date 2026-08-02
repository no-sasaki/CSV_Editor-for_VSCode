import { createTranslator, resolveLocale, Translator } from '../shared/i18n';

/** HTML の lang は拡張ホストが vscode.env.language から設定する。 */
export const t: Translator = createTranslator(resolveLocale(document.documentElement.lang));
