import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CASE_ID = "SYSTEM-TOOLS-OFFICE-SMOKE-001";

function readFirstExisting(candidates: string[]) {
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing source for ${CASE_ID}: ${candidates.join(" | ")}`);
  return readFileSync(found, "utf8");
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../../../../../");
const policy = readFileSync(new URL("./system-tool-policy.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const native = readFileSync(new URL("./desktop-native-capability-service.ts", import.meta.url), "utf8");
const tree = readFirstExisting([
  resolve(here, "../renderer/app/desktop-model.tsx"),
  resolve(repoRoot, "platforms/windows/apps/desktop/src/renderer/app/desktop-model.tsx")
]);
const ui = readFirstExisting([
  resolve(here, "../renderer/ui.tsx"),
  resolve(repoRoot, "platforms/windows/apps/desktop/src/renderer/ui.tsx")
]);
const menu = readFirstExisting([
  resolve(here, "../renderer/app/LocalFileContextMenu.tsx"),
  resolve(repoRoot, "shared/apps/desktop/src/renderer/app/LocalFileContextMenu.tsx")
]);
const settings = readFirstExisting([
  resolve(here, "../renderer/app/SettingsWorkspace.tsx"),
  resolve(repoRoot, "shared/apps/desktop/src/renderer/app/SettingsWorkspace.tsx")
]);

test(`${CASE_ID} catalogs office apps and opens files with the OS default association`, () => {
  for (const id of ["word", "excel", "powerpoint", "outlook", "wps-writer", "wps-et", "wps-wpp", "acrobat", "notepad", "chrome", "edge"]) {
    assert.match(policy, new RegExp(`id: "${id}"`));
  }
  assert.match(policy, /kind: "office"/);
  assert.match(policy, /queryWindowsAppPath/);
  assert.match(policy, /windowsKnownExecutables/);

  const openWith = main.slice(main.indexOf('input.action === "open-with"'), main.indexOf('input.action === "open-tool"'));
  assert.match(openWith, /electronShell\.openPath\(targetPath\)/);
  assert.match(openWith, /已用系统应用打开。/);
  assert.doesNotMatch(openWith, /OpenAs_RunDLL/);

  assert.match(native, /tool\.kind === "office"/);
  assert.match(menu, /用系统默认打开/);
  assert.match(menu, /performFileAction\("open-with"\)/);
  assert.match(tree, /onOpenFileWithDefault\?/);
  assert.match(tree, /onDoubleClick/);
  assert.match(ui, /action: "open-with"/);
  assert.match(ui, /onOpenFileWithDefault=\{openWorkspaceFileWithSystemDefault\}/);
  assert.match(settings, /办公软件/);
  assert.match(settings, /systemToolKindLabel/);
});
