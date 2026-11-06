import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("acquires the desktop single-instance lock before opening Codex storage", async () => {
  const source = await readFile(new URL("./index.ts", import.meta.url), "utf8");
  const lockIndex = source.indexOf("app.requestSingleInstanceLock()");
  const storageIndex = source.indexOf("new CodexStorage(workspaceStateRoot)");
  assert.ok(lockIndex >= 0);
  assert.ok(storageIndex >= 0);
  assert.ok(lockIndex < storageIndex, "Codex storage opened before the single-instance lock");
  assert.match(source.slice(lockIndex, storageIndex), /process\.exit\(0\)/u);
});

test("second-instance raises the main window via showMainWindow (Codex-style restore)", async () => {
  const source = await readFile(new URL("./index.ts", import.meta.url), "utf8");
  const start = source.indexOf('app.on("second-instance"');
  assert.ok(start >= 0, "second-instance handler must exist");
  const chunk = source.slice(start, start + 220);
  assert.match(chunk, /showMainWindow\(\)/u);
  assert.doesNotMatch(chunk, /if\s*\(\s*!window\s*\|\|\s*window\.isDestroyed\(\)\s*\)\s*return/u);
});
