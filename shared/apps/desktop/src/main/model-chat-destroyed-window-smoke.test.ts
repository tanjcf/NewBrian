/**
 * MODEL-CHAT-DESTROYED-WINDOW-SMOKE-001
 * A destroyed renderer must not turn an in-flight model turn into model_request_failed.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { sendWhileRendererAlive } from "./model-chat-window-delivery.ts";

export const CASE_ID = "MODEL-CHAT-DESTROYED-WINDOW-SMOKE-001";

test(`${CASE_ID} skips a destroyed sender and swallows Electron destroy errors`, () => {
  const sent: unknown[] = [];
  sendWhileRendererAlive({
    isDestroyed: () => true,
    send: (_channel, payload) => sent.push(payload)
  }, "stream", { ok: true });
  assert.deepEqual(sent, []);

  assert.doesNotThrow(() => sendWhileRendererAlive({
    send: () => { throw new Error("Object has been destroyed"); }
  }, "stream", { ok: false }));

  assert.throws(() => sendWhileRendererAlive({
    send: () => { throw new Error("gateway down"); }
  }, "stream", {}), /gateway down/);
});

test(`${CASE_ID} model stream delivery and main-window publish both guard destroyed objects`, () => {
  const service = readFileSync(new URL("./model-chat-service.ts", import.meta.url), "utf8");
  assert.equal(service.includes("sender.send("), false);
  assert.match(service, /sendWhileRendererAlive\(sender,/);

  const mainCandidates = [
    new URL("./index.ts", import.meta.url),
    new URL("../../../../../platforms/windows/apps/desktop/src/main/index.ts", import.meta.url)
  ];
  const mainUrl = mainCandidates.find((url) => existsSync(url));
  assert.ok(mainUrl, "windows main index must exist");
  const main = readFileSync(mainUrl, "utf8");
  const publish = main.slice(main.indexOf("function publishAssistantActivity"), main.indexOf("async function renameWorkspaceThread"));
  assert.match(publish, /sendToMainWindow\(/);
  assert.doesNotMatch(publish, /webContents\.send\(/);
  const helper = main.slice(main.indexOf("function sendToMainWindow"), main.indexOf("function publishAssistantActivity"));
  assert.match(helper, /isDestroyed\(\)/);
  assert.match(helper, /has been destroyed/);
});
