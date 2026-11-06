/**
 * DESKTOP-TRAY-RESTORE-SMOKE-001
 * Closing the main window must hide (not destroy) so the tray can restore the same window.
 * Tray right-click must pop a cached menu after the hidden-icons flyout releases,
 * and must not wait on catalog IO.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

export const CASE_ID = "DESKTOP-TRAY-RESTORE-SMOKE-001";

test(`${CASE_ID} close hides the live window unless quit is explicit`, () => {
  const policy = readFileSync(new URL("./desktop-window-policy.ts", import.meta.url), "utf8");
  const policyStart = policy.indexOf("export function shouldHideWindowOnClose");
  assert.ok(policyStart >= 0, "shouldHideWindowOnClose must exist");
  const policyChunk = policy.slice(policyStart, policyStart + 420);
  assert.match(policyChunk, /return\s*!explicitQuit/);
  assert.doesNotMatch(policyChunk, /return\s+false\s*;/);

  const main = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
  const closeStart = main.indexOf('window.on("close"');
  assert.ok(closeStart >= 0, "main window close handler must exist");
  const closeChunk = main.slice(closeStart, closeStart + 280);
  assert.match(closeChunk, /shouldHideWindowOnClose\(explicitQuitRequested\)/);
  assert.match(closeChunk, /event\.preventDefault\(\)/);
  assert.match(closeChunk, /window\.hide\(\)/);
});

test(`${CASE_ID} tray right-click pops a cached menu and never blocks on catalog IO`, () => {
  const source = readFileSync(new URL("./desktop-tray-service.ts", import.meta.url), "utf8");
  assert.match(source, /this\.contextMenu = this\.buildStaticMenu\(\)/);
  assert.match(source, /tray\.on\("right-click", \(\) => this\.scheduleContextMenu\(\)\)/);
  assert.match(source, /tray\.popUpContextMenu\(menu\)/);
  assert.match(source, /void this\.refreshMenu\(\)/);
  assert.match(source, /async refreshMenu\(/);
  assert.doesNotMatch(source, /\.setContextMenu\(/);
  const handlerStart = source.indexOf("private scheduleContextMenu()");
  assert.ok(handlerStart >= 0);
  const handler = source.slice(handlerStart, source.indexOf("async refreshMenu()"));
  assert.doesNotMatch(handler, /readWorkspaces|buildMenu|await /);
});

test(`${CASE_ID} tray open and quit wire to showMainWindow and explicit quit`, () => {
  const main = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
  const start = main.indexOf("function createDesktopTray");
  assert.ok(start >= 0, "createDesktopTray must exist");
  const chunk = main.slice(start, start + 900);
  assert.match(chunk, /showWindow:\s*\(\)\s*=>\s*\{\s*showMainWindow\(\);\s*\}/);
  assert.match(chunk, /quit:\s*\(\)\s*=>\s*\{\s*explicitQuitRequested\s*=\s*true;\s*app\.quit\(\);\s*\}/);
});
