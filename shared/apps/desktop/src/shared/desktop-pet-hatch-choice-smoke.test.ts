/**
 * DESKTOP-PET-HATCH-CHOICE-SMOKE-001
 * Choosing a pet in the hatch window must return a result to the page.
 * A cloud failure must not disappear with no visible reaction.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

export const CASE_ID = "DESKTOP-PET-HATCH-CHOICE-SMOKE-001";

function readFirst(urls: URL[]) {
  for (const url of urls) {
    if (existsSync(url)) return readFileSync(url, "utf8");
  }
  throw new Error(`Missing source: ${urls.map((url) => url.pathname).join(" | ")}`);
}

test(`${CASE_ID} hatch choice invokes the host and shows a failure on the page`, () => {
  const preload = readFileSync(new URL("../preload/desktop-pet.ts", import.meta.url), "utf8");
  assert.match(preload, /hatch:\s*\(payload: unknown\) => ipcRenderer\.invoke\(petIpcChannels\.hatch, payload\)/);

  const ipc = readFileSync(new URL("../main/desktop-pet-ipc.ts", import.meta.url), "utf8");
  assert.match(ipc, /ipcMain\.handle\(petIpcChannels\.hatch/);
  assert.doesNotMatch(ipc, /ipcMain\.on\(petIpcChannels\.hatch/);

  const service = readFileSync(new URL("../main/desktop-pet-service.ts", import.meta.url), "utf8");
  const hatchStart = service.indexOf("async hatch(");
  assert.ok(hatchStart >= 0);
  const hatch = service.slice(hatchStart, service.indexOf("async act(", hatchStart));
  assert.match(hatch, /return \{\s*ok: false/);
  assert.match(hatch, /return \{ ok: true \}/);
  assert.match(hatch, /云端已连通，但没有孵出芯芯/);
  assert.match(hatch, /登录已失效，请重新登录后再接芯芯回家/);
  assert.doesNotMatch(hatch, /云端不可用/);
  assert.doesNotMatch(hatch, /throw error/);
  assert.match(service, /petRequest<\{ ok\?: boolean; cloud\?: boolean \}>\(cloudOrigin, "GET", "\/health"\)/);
  assert.doesNotMatch(service, /petRequest<\{ ok\?: boolean \}>\(cloudOrigin, "GET", "\/snapshot"\)/);

  const cloud = readFileSync(new URL("../main/desktop-pet-cloud.ts", import.meta.url), "utf8");
  assert.match(cloud, /if \(!token && !retried && this\.auth\.refreshAccessToken\)/);

  const page = readFirst([
    new URL("../../../../../pet/src/hatch.js", import.meta.url),
    new URL("../../../../../../pet/src/hatch.js", import.meta.url)
  ]);
  assert.match(page, /正在接它回家/);
  assert.match(page, /hatch-status/);
  assert.match(page, /value\.ok === false/);
});
