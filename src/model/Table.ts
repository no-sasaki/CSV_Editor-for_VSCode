import { ParseResult, Row, Cell } from '../csv/parser';
import { Dialect } from '../csv/dialect';
import { Diagnostic } from '../csv/diagnostics';

/**
 * ADR-6: 表モデルクラス。表示順(viewOrder)による間接参照をサポート
 */
export class Table {
  private parseResult: ParseResult;
  /** 表示順 → テキスト上の実データ行インデックスのマップ (ADR-6) */
  public viewOrder: Int32Array;

  constructor(parseResult: ParseResult) {
    this.parseResult = parseResult;
    // 初期状態は恒等写像 [0, 1, 2, ..., n-1]
    const rowCount = parseResult.rows.length;
    this.viewOrder = new Int32Array(rowCount);
    for (let i = 0; i < rowCount; i++) {
      this.viewOrder[i] = i;
    }
  }

  /**
   * ParseResult を更新し、viewOrder も再初期化する
   */
  public updateParseResult(parseResult: ParseResult): void {
    this.parseResult = parseResult;
    const rowCount = parseResult.rows.length;
    this.viewOrder = new Int32Array(rowCount);
    for (let i = 0; i < rowCount; i++) {
      this.viewOrder[i] = i;
    }
  }

  /**
   * 表示行数（レコード数）を取得
   */
  public get rowCount(): number {
    return this.viewOrder.length;
  }

  /** フィルター前を含む実データ行数。保存対象は常にこちら全体である。 */
  public get sourceRowCount(): number {
    return this.parseResult.rows.length;
  }

  /**
   * 最大列数を取得
   */
  public get columnCount(): number {
    if (this.parseResult.rows.length === 0) return 0;
    let maxCols = 0;
    for (const r of this.parseResult.rows) {
      if (r.cells.length > maxCols) {
        maxCols = r.cells.length;
      }
    }
    return maxCols;
  }

  /**
   * Dialect 情報を取得
   */
  public get dialect(): Dialect {
    return this.parseResult.dialect;
  }

  /**
   * Diagnostics 情報を取得
   */
  public get diagnostics(): Diagnostic[] {
    return this.parseResult.diagnostics;
  }

  /**
   * 表示行インデックスから実際の ParseResult の Row を取得する (ADR-6)
   */
  public getRow(viewRowIndex: number): Row | undefined {
    if (viewRowIndex < 0 || viewRowIndex >= this.viewOrder.length) {
      return undefined;
    }
    const realIndex = this.viewOrder[viewRowIndex];
    return this.parseResult.rows[realIndex];
  }

  /** 実データ行インデックスから行を取得する。並べ替え・フィルターの判定専用。 */
  public getSourceRow(sourceRowIndex: number): Row | undefined {
    return this.parseResult.rows[sourceRowIndex];
  }

  /**
   * ADR-6: 表示順だけを差し替える。CSV テキストは変更しないため非表示行も保存対象に残る。
   */
  public setViewOrder(sourceRowIndices: readonly number[]): void {
    const unique = new Set(sourceRowIndices);
    if (unique.size !== sourceRowIndices.length || sourceRowIndices.some((index) => index < 0 || index >= this.sourceRowCount)) {
      throw new RangeError('表示順に不正な実データ行インデックスが含まれています。');
    }
    this.viewOrder = Int32Array.from(sourceRowIndices);
  }

  /**
   * 表示行インデックスと列インデックスから Cell を取得する
   */
  public getCell(viewRowIndex: number, colIndex: number): Cell | undefined {
    const row = this.getRow(viewRowIndex);
    if (!row || colIndex < 0 || colIndex >= row.cells.length) {
      return undefined;
    }
    return row.cells[colIndex];
  }

  /**
   * CSV-KEY-001: 値が存在する最終行 × 最終列の交点を求める（空行・空列を除外）
   */
  public findLastContentCell(): { row: number; col: number } {
    let lastRow = 0;
    let lastCol = 0;

    for (let r = 0; r < this.viewOrder.length; r++) {
      const realRowIdx = this.viewOrder[r];
      const row = this.parseResult.rows[realRowIdx];
      if (!row) continue;

      for (let c = 0; c < row.cells.length; c++) {
        if (row.cells[c].value.trim() !== '') {
          if (r > lastRow) lastRow = r;
          if (c > lastCol) lastCol = c;
        }
      }
    }

    return { row: lastRow, col: lastCol };
  }

  /**
   * 列記号（A, B, ..., Z, AA, AB, ...）を生成する
   */
  public static getColumnLabel(colIndex: number): string {
    let label = '';
    let num = colIndex;
    while (num >= 0) {
      label = String.fromCharCode(65 + (num % 26)) + label;
      num = Math.floor(num / 26) - 1;
    }
    return label;
  }
}
