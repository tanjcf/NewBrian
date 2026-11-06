/**
 * SINGLE-INSTANCE-RESTORE-SMOKE-001
 * Second desktop/tray launch must raise the main window like Codex (showMainWindow).
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

export const CASE_ID = "SINGLE-INSTANCE-RESTORE-SMOKE-001";

test(`${CASE_ID} acquires the single-instance lock before Codex storage`, async () => {
  const source = await readFile(new URL("./index.ts", import.meta.url), "utf8");
  const lockIndex = source.indexOf("app.requestSingleInstanceLock()");
  const storageIndex = source.indexOf("new CodexStorage(workspaceStateRoot)");
  assert.ok(lockIndex >= 0);
  assert.ok(storageIndex >= 0);
  assert.ok(lockIndex < storageIndex, "Codex storage opened before the single-instance lock");
  assert.match(source.slice(lockIndex, storageIndex), /process\.exit\(0\)/u);
});

test(`${CASE_ID} second-instance raises the main window via showMainWindow`, async () => {
  const source = await readFile(new URL("./index.ts", import.meta.url), "utf8");
  const start = source.indexOf('app.on("second-instance"');
  assert.ok(start >= 0, "second-instance handler must exist");
  const chunk = source.slice(start, start + 220);
  assert.match(chunk, /showMainWindow\(\)/u);
  assert.doesNotMatch(chunk, /if\s*\(\s*!window\s*\|\|\s*window\.isDestroyed\(\)\s*\)\s*return/u);
});
