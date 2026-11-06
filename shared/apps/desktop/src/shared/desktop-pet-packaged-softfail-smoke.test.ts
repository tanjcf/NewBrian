import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

export const CASE_ID = "DESKTOP-PET-PACKAGED-SOFTFAIL-SMOKE-001";

function readFirst(urls: URL[]) {
  for (const url of urls) {
    if (existsSync(url)) return readFileSync(url, "utf8");
  }
  throw new Error(`Missing source: ${urls.map((url) => url.pathname).join(" | ")}`);
}

test(`${CASE_ID} packaged pet start never throws on missing local MySQL and keeps hatch above the main window`, () => {
  const service = readFileSync(new URL("../main/desktop-pet-service.ts", import.meta.url), "utf8");

  assert.match(service, /await this\.ensureApi\(\{\s*optional:\s*true\s*\}\)/);
  assert.match(service, /if \(app\.isPackaged\) return;/);
  assert.match(service, /Never throw — missing local API must not block pet toggle or hatch/);
  assert.doesNotMatch(
    service,
    /throw new Error\("pet MySQL 后端没有起来/
  );
  assert.doesNotMatch(
    service,
    /throw new Error\("pet 后端入口不存在"\)/
  );

  assert.match(service, /presentDialogWindow\(/);
  assert.match(service, /setAlwaysOnTop\(true, "pop-up-menu"\)/);
  assert.match(service, /createHatchWindow[\s\S]*presentDialogWindow\(this\.hatchWindow\)/);
  assert.match(service, /this\.presentDialogWindow\(this\.hatchWindow\)/);

  const main = readFirst([
    new URL("../../../../../platforms/windows/apps/desktop/src/main/index.ts", import.meta.url),
    new URL("../main/index.ts", import.meta.url)
  ]);
  assert.match(main, /desktop pet start soft-failed \(preferences kept\)/);
  assert.match(main, /desktop pet retry soft-failed/);
  assert.doesNotMatch(main, /芯芯启动失败/);
  assert.doesNotMatch(main, /pet:\s*\{\s*\.\.\.preferences\.pet,\s*enabled:\s*false\s*\}/);
  assert.match(main, /return preferences;/);
});
