import * as assert from 'assert';
import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

function ensureCSVFile(filePath: string, targetSizeBytes: number): void {
  if (fs.existsSync(filePath) && fs.statSync(filePath).size >= targetSizeBytes - 1024) {
    return;
  }
  const writeStream = fs.createWriteStream(filePath);
  let currentBytes = 0;
  let row = 1;
  const header = 'id,name,email,city,country,score,date,status,notes,description\n';
  writeStream.write(header);
  currentBytes += Buffer.byteLength(header);

  while (currentBytes < targetSizeBytes) {
    const line = `${row},"User ${row}","user${row}@example.com","Tokyo","Japan",${(row * 17) % 100},"2026-08-02","Active","Some notes here for user ${row}","Detailed description text for row ${row} in CSV editor testing."\n`;
    const len = Buffer.byteLength(line);
    if (currentBytes + len > targetSizeBytes) {
      break;
    }
    writeStream.write(line);
    currentBytes += len;
    row++;
  }
  writeStream.end();
}

suite('CSV Editor E2E File Size Measurement Test Suite', () => {
  const scratchDir = '/home/popos/scratch';

  suiteSetup(() => {
    if (!fs.existsSync(scratchDir)) {
      fs.mkdirSync(scratchDir, { recursive: true });
    }
    ensureCSVFile(path.join(scratchDir, 'test_20MB.csv'), 20 * 1024 * 1024);
    ensureCSVFile(path.join(scratchDir, 'test_50MB.csv'), 50 * 1024 * 1024);
    ensureCSVFile(path.join(scratchDir, 'test_80MB.csv'), 80 * 1024 * 1024);
  });

  test('Extension Registration', async () => {
    const ext = vscode.extensions.getExtension('popos.csv-editor');
    assert.ok(ext !== undefined, 'CSV Editor extension should be registered in VS Code environment');
    if (ext && !ext.isActive) {
      await ext.activate();
    }
    assert.strictEqual(ext?.isActive, true, 'CSV Editor extension should be active');
  });

  test('Open 20MB CSV in VS Code TextDocument (M0 Measurement)', async () => {
    const filePath = path.join(scratchDir, 'test_20MB.csv');
    const uri = vscode.Uri.file(filePath);
    const start = Date.now();
    const doc = await vscode.workspace.openTextDocument(uri);
    const duration = Date.now() - start;
    console.log(`[E2E Real Measurement] 20MB loaded in ${duration} ms, lineCount=${doc.lineCount}`);
    assert.ok(doc.lineCount > 100000, '20MB CSV line count should be > 100,000');
  });

  test('Open 50MB CSV in VS Code TextDocument (M0 Measurement)', async () => {
    const filePath = path.join(scratchDir, 'test_50MB.csv');
    const uri = vscode.Uri.file(filePath);
    const start = Date.now();
    const doc = await vscode.workspace.openTextDocument(uri);
    const duration = Date.now() - start;
    console.log(`[E2E Real Measurement] 50MB loaded in ${duration} ms, lineCount=${doc.lineCount}`);
    assert.ok(doc.lineCount > 200000, '50MB CSV line count should be > 200,000');
  });

  test('Open 80MB CSV in VS Code TextDocument (M0 Measurement: Expect Synchronization Limit Error)', async () => {
    const filePath = path.join(scratchDir, 'test_80MB.csv');
    const uri = vscode.Uri.file(filePath);
    let errorOccurred = false;
    let errorMessage = '';
    try {
      await vscode.workspace.openTextDocument(uri);
    } catch (err: unknown) {
      errorOccurred = true;
      errorMessage = err instanceof Error ? err.message : String(err);
      console.log(`[E2E Real Measurement] 80MB openTextDocument correctly rejected: ${errorMessage}`);
    }
    assert.strictEqual(errorOccurred, true, '80MB CSV must fail to open via TextDocument due to Extension Host limit');
    assert.ok(errorMessage.includes('Files above 50MB cannot be synchronized'), 'Error message must specify 50MB synchronization limit');
  });
});
