import { Cell, Row } from './parser';

/**
 * セルテキスト上の絶対開始位置を取得する (ADR-8)
 */
export function getAbsoluteCellStart(row: Row, cell: Cell): number {
  return row.start + cell.start;
}

/**
 * セルテキスト上の絶対終了位置を取得する (ADR-8)
 */
export function getAbsoluteCellEnd(row: Row, cell: Cell): number {
  return row.start + cell.end;
}
