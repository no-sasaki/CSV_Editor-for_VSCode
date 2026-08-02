import { Table } from '../Table';

export interface PureTextEdit {
  /** 変更開始位置（ファイル先頭からの絶対文字オフセット） */
  startOffset: number;
  /** 変更終了位置（ファイル先頭からの絶対文字オフセット） */
  endOffset: number;
  /** 置き換える新しい文字列 */
  newText: string;
}

/**
 * ADR-3 / ADR-2: テーブルに対する操作を受け取り、テキストへの差分（TextEdit）を返す純粋関数。
 * VS Code API や DOM には依存しない。
 */
export type Operation<TParams> = (
  table: Table,
  params: TParams
) => PureTextEdit[];

export type TextSourcingOperation<TParams> = (
  table: Table,
  params: TParams,
  getOriginalText: (start: number, end: number) => string
) => PureTextEdit[];
