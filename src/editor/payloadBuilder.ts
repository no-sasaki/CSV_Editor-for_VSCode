import { ParseResult } from '../csv/parser';
import { TableMetaPayload, GridConfig } from '../shared/protocol';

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
