export type Locale = 'en' | 'ja';

type MessageValues = Record<string, string | number>;

const messages = {
  en: {
    fileOpenFailed: 'Unable to open the file.',
    fileTooLarge: 'This file is {size} MB, which exceeds this editor\'s {limit}MB limit.\nOpen it in the text editor or split it before trying again.',
    editApplyFailed: 'Could not apply the edit. Your changes have not been saved.',
    encodingWarning: 'This file appears to be {encoding}, which does not match the current display. Reopen with Encoding before editing.',
    crSaveWarning: 'This file uses CR line endings. Saving it will change them to LF or CRLF.',
    reopenWithEncoding: 'Reopen with Encoding',
    search: 'Search',
    replace: 'Replace',
    all: 'All',
    selection: 'Selection',
    selectedRows: 'Selected rows',
    selectedColumns: 'Selected columns',
    matchCase: 'Match case',
    matchCell: 'Match whole cell',
    regularExpression: 'Use regular expression',
    previous: 'Previous',
    next: 'Next',
    preview: 'Preview',
    replaceAll: 'Replace all',
    cancel: 'Cancel',
    noMatches: 'No matches',
    matchPosition: '{total} of {current} matches',
    replaceProgress: 'Replacing: {processed}/{total} rows, {matches} matches',
    replaceDone: 'Replacement complete.',
    previewEntry: 'Row {row}, column {column}: {before} → {after}',
    previewSummary: '{count} matches',
    delimiter: 'Delimiter: {value}',
    tab: 'Tab',
    ascending: 'Sort ascending',
    descending: 'Sort descending',
    equals: 'Equals',
    contains: 'Contains',
    startsWith: 'Starts with',
    endsWith: 'Ends with',
    empty: 'Empty',
    notEmpty: 'Not empty',
    filterValue: 'Filter value',
    filter: 'Filter',
    clearTransforms: 'Clear sort and filter',
    previewInjection: 'Preview formula protection',
    shortcuts: 'Keyboard shortcuts',
    shortcutsDescription: 'Enter/F2: Edit  Esc: Cancel edit  Delete/Backspace: Clear\nCtrl/⌘+Arrow: Move to edge  Page Up/Down: Move one page\nTab/Shift+Tab: Next/previous cell  Alt/Option+Enter: New line in cell',
    noInjectionChanges: 'No values that could be interpreted as formulas were found.',
    injectionChanges: '{count} cells will be changed. Review the contents before applying.',
    applyAfterReview: 'Apply after review',
    insertRowAbove: 'Insert row above',
    copyRow: 'Copy row',
    cutRow: 'Cut row',
    moveRowUp: 'Move row up',
    autoFitRow: 'Auto-fit row height',
    insertRowBelow: 'Insert row below',
    deleteRow: 'Delete row',
    copyColumn: 'Copy column',
    cutColumn: 'Cut column',
    autoFitColumn: 'Auto-fit column width',
    sortAscending: 'Sort ascending',
    sortDescending: 'Sort descending',
    filterNotEmpty: 'Filter: non-empty',
    insertColumnLeft: 'Insert column left',
    copy: 'Copy',
    cut: 'Cut',
    paste: 'Paste',
    insertColumnRight: 'Insert column right',
    deleteColumn: 'Delete column',
    moveColumnLeft: 'Move column left',
    moveColumnRight: 'Move column right',
    clearCells: 'Clear cells',
    noSelection: 'No cell selected',
    selectedCell: 'Selected: row {row}, column {column}',
    selectedCells: 'Selected: {rows} rows × {columns} columns ({cells} cells)',
    errorsWarnings: 'Errors/warnings: {count}',
    status: '{rows} rows × {columns} columns | {selection}{diagnostics} | FPS: {fps} | UTF-8',
    ariaCell: 'Row {row}, column {column}, value: {value}',
    regexSyntaxError: 'Regular expression syntax error: {reason}',
    regexTimeout: 'Regular expression processing timed out ({timeout}ms). Review the pattern.',
    regexExecutionError: 'Regular expression execution error: {reason}',
    unknownError: 'Unknown error',
    replaceTargetMissing: 'The replacement target cell was not found.',
    pasteSizeMismatch: 'Clipboard data does not evenly fit the selected range. Nothing was pasted.',
  },
  ja: {
    fileOpenFailed: 'ファイルを開けません。',
    fileTooLarge: 'このファイルは {size} MB あり、本エディタの上限 {limit}MB を超えています。\nテキストエディタで開くか、分割してからお試しください。',
    editApplyFailed: '編集を適用できませんでした。変更は保存されていません。',
    encodingWarning: 'このファイルは {encoding} と推定されますが、現在の表示と一致しません。編集前に「エンコード付きで再度開く」を実行してください。',
    crSaveWarning: 'このファイルは CR 単独改行です。保存すると改行コードが LF または CRLF に変わります。',
    reopenWithEncoding: 'エンコード付きで再度開く',
    search: '検索', replace: '置換', all: '全体', selection: '選択範囲', selectedRows: '選択行', selectedColumns: '選択列',
    matchCase: '大小区別', matchCell: 'セル全体', regularExpression: '正規表現', previous: '前へ', next: '次へ', preview: 'プレビュー', replaceAll: 'すべて置換', cancel: 'キャンセル',
    noMatches: '一致なし', matchPosition: '{total}件中{current}件目', replaceProgress: '置換中: {processed}/{total} 行、{matches} 件', replaceDone: '置換が完了しました。', previewEntry: '行{row} 列{column}: {before} → {after}', previewSummary: '{count} 件',
    delimiter: '区切り: {value}', tab: 'タブ', ascending: '昇順', descending: '降順', equals: '完全一致', contains: '部分一致', startsWith: '前方一致', endsWith: '後方一致', empty: '空セル', notEmpty: '空セル以外', filterValue: 'フィルター値', filter: 'フィルター', clearTransforms: '並べ替え・フィルターを解除', previewInjection: '数式対策をプレビュー', shortcuts: 'ショートカット一覧',
    shortcutsDescription: 'Enter/F2: 編集  Esc: 編集取消  Delete/Backspace: クリア\nCtrl/⌘+矢印: 端へ移動  Page Up/Down: 1画面移動\nTab/Shift+Tab: 次/前のセル  Alt/Option+Enter: セル内改行',
    noInjectionChanges: '数式として解釈されうる値はありません。', injectionChanges: '{count} セルを変更します。内容を確認して適用してください。', applyAfterReview: '確認して適用',
    insertRowAbove: '行を上に挿入', copyRow: '行をコピー', cutRow: '行を切り取り', moveRowUp: '行を上へ移動', autoFitRow: '行高を自動調整', insertRowBelow: '行を下に挿入', deleteRow: '行を削除', copyColumn: '列をコピー', cutColumn: '列を切り取り', autoFitColumn: '列幅を自動調整', sortAscending: '昇順に並べ替え', sortDescending: '降順に並べ替え', filterNotEmpty: 'フィルター（空セル以外）', insertColumnLeft: '列を左に挿入', copy: 'コピー', cut: '切り取り', paste: '貼り付け', insertColumnRight: '列を右に挿入', deleteColumn: '列を削除', moveColumnLeft: '列を左へ移動', moveColumnRight: '列を右へ移動', clearCells: 'セルをクリア',
    noSelection: 'セル選択なし', selectedCell: '選択: 行 {row}, 列 {column}', selectedCells: '選択: {rows} 行 × {columns} 列 ({cells} セル)', errorsWarnings: 'エラー・警告: {count}', status: '{rows} 行 × {columns} 列 | {selection}{diagnostics} | FPS: {fps} | UTF-8', ariaCell: '行 {row}, 列 {column}, 値: {value}',
    regexSyntaxError: '正規表現の文法エラー: {reason}', regexTimeout: '正規表現の処理がタイムアウト（{timeout}ms）しました。パターンの見直しをお願いします。', regexExecutionError: '正規表現の実行エラー: {reason}', unknownError: '不明なエラー', replaceTargetMissing: '置換対象のセルが見つかりません。', pasteSizeMismatch: 'クリップボードの大きさを選択範囲へ割り切れないため、貼り付けを中止しました。',
  },
} as const;

export type MessageKey = keyof typeof messages.en;

export function resolveLocale(language: string | undefined): Locale {
  return language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export interface Translator {
  locale: Locale;
  t(key: MessageKey, values?: MessageValues): string;
}

export function createTranslator(locale: Locale): Translator {
  return {
    locale,
    t(key, values = {}) {
      return messages[locale][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
    },
  };
}
