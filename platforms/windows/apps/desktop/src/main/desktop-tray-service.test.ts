import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

test("tray right-click pops a cached menu and never waits on catalog IO", () => {
  const source = readFileSync(new URL("./desktop-tray-service.ts", import.meta.url), "utf8");
  assert.match(source, /this\.contextMenu = this\.buildStaticMenu\(\)/);
  assert.match(source, /tray\.on\("right-click", \(\) => this\.scheduleContextMenu\(\)\)/);
  assert.match(source, /tray\.popUpContextMenu\(menu\)/);
  assert.match(source, /void this\.refreshMenu\(\)/);
  assert.doesNotMatch(source, /\.setContextMenu\(/);
  const handlerStart = source.indexOf("private scheduleContextMenu()");
  assert.ok(handlerStart >= 0);
  const handler = source.slice(handlerStart, source.indexOf("async refreshMenu()"));
  assert.doesNotMatch(handler, /readWorkspaces|buildMenu|await /);
});
