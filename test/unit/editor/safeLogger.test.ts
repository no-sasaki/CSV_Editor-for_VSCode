import { describe, expect, it } from 'vitest';
import { formatSafeErrorLog } from '../../../src/editor/safeLogger';

describe('Safe Logger', () => {
  it('CSV-ERR-004: ログにセル値を含めず、種別と行列だけを記録する', () => {
    const secretCellValue = '<script>個人情報@example.com</script>';
    const line = formatSafeErrorLog({
      category: 'workspace-edit-apply',
      row: 12,
      column: 3,
      error: new Error(secretCellValue),
    });

    expect(line).toContain('種別=workspace-edit-apply');
    expect(line).toContain('行=12 列=3');
    expect(line).not.toContain(secretCellValue);
    expect(line).not.toContain('<script>');
  });
});
