import { ParseResult } from '../csv/parser';
import { TableMetaPayload, GridConfig } from '../shared/protocol';
import { Table } from '../model/Table';

/**
 * プロバイダとユニットテストの両方から直接呼び出される完全な純粋メタ情報構築関数
 */
export function buildMetaPayload(parseResult: ParseResult, savedConfig: GridConfig): TableMetaPayload {
  const totalRows = parseResult.rows.length;
  let maxCols = 0;
  for (const r of parseResult.rows) {
    if (r.cells.length > maxCols) maxCols = r.cells.length;
  }

  // ADR-2: isIdentityViewOrder: true により 20万行でも 1MB 未満 (約 300 bytes) を保証
  return {
    totalRows,
    totalCols: maxCols,
    isIdentityViewOrder: true,
    dialect: parseResult.dialect,
    diagnostics: parseResult.diagnostics,
    config: savedConfig,
  };
}

/** ADR-6 の表示順を Webview へ渡す。恒等写像だけは転送を省略する。 */
export function buildTableMetaPayload(table: Table, savedConfig: GridConfig): TableMetaPayload {
  const viewOrder = Array.from(table.viewOrder);
  const isIdentityViewOrder = viewOrder.every((sourceIndex, viewIndex) => sourceIndex === viewIndex);
  const payload: TableMetaPayload = {
    totalRows: table.rowCount,
    totalCols: table.columnCount,
    isIdentityViewOrder,
    dialect: table.dialect,
    diagnostics: table.diagnostics,
    config: savedConfig,
  };
  return isIdentityViewOrder ? payload : { ...payload, viewOrder };
}
