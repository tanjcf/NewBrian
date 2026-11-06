/**
 * DESKTOP-PET-CLOUD-UNAVAILABLE-SMOKE-001
 * Production pet cloud health is `{gateway}/api/desktop/pet/health` → { ok:true, cloud:true }.
 * Gateway root `/health` 404s and must not be reported as "云端不可用".
 * An empty access token refreshes once before hatch gives up.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

export const CASE_ID = "DESKTOP-PET-CLOUD-UNAVAILABLE-SMOKE-001";

test(`${CASE_ID} hatch does not call a live pet cloud unavailable`, () => {
  const service = readFileSync(new URL("../main/desktop-pet-service.ts", import.meta.url), "utf8");
  const hatchStart = service.indexOf("async hatch(");
  assert.ok(hatchStart >= 0);
  const hatch = service.slice(hatchStart, service.indexOf("async act(", hatchStart));
  assert.doesNotMatch(hatch, /云端不可用/);
  assert.match(hatch, /云端已连通，但没有孵出芯芯/);
  assert.match(hatch, /登录已失效，请重新登录后再接芯芯回家/);
  assert.match(hatch, /code === "PET_ALREADY_BOUND"/);
  assert.match(hatch, /if \(!this\.pet\) failure = message/);

  const healthStart = service.indexOf("private async cloudHealthy(");
  assert.ok(healthStart >= 0);
  const health = service.slice(healthStart, service.indexOf("private async currentAccountId(", healthStart));
  const petHealthAt = health.indexOf('petRequest<{ ok?: boolean; cloud?: boolean }>(cloudOrigin, "GET", "/health")');
  const rootHealthAt = health.indexOf('cloudOrigin.replace(/\\/api\\/desktop\\/pet$/u, "")');
  assert.ok(petHealthAt >= 0, "pet cloud health must be probed on the pet origin");
  assert.ok(rootHealthAt > petHealthAt, "gateway root /health is only a fallback after pet /health");
  assert.doesNotMatch(health, /"GET", "\/snapshot"/);

  const cloud = readFileSync(new URL("../main/desktop-pet-cloud.ts", import.meta.url), "utf8");
  const callStart = cloud.indexOf("private async callOnce");
  assert.ok(callStart >= 0);
  const call = cloud.slice(callStart, cloud.indexOf("private request<", callStart));
  assert.match(call, /if \(!token && !retried && this\.auth\.refreshAccessToken\)/);
  const refreshAt = call.indexOf("refreshAccessToken");
  const throwUnauthAt = call.indexOf('code = "PET_UNAUTH"');
  assert.ok(refreshAt >= 0 && throwUnauthAt > refreshAt);
});
