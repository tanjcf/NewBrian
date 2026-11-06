import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CASE_ID = "SYSTEM-TOOL-NATIVE-ICON-SMOKE-001";

function readFirstExisting(candidates: string[]) {
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing source for ${CASE_ID}: ${candidates.join(" | ")}`);
  return readFileSync(found, "utf8");
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../../../../../");
const policy = readFileSync(new URL("./system-tool-policy.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const protocol = readFirstExisting([
  resolve(here, "../../../../packages/protocol/src/index.ts"),
  resolve(repoRoot, "platforms/windows/packages/protocol/src/index.ts")
]);
const model = readFirstExisting([
  resolve(here, "../renderer/app/desktop-model.tsx"),
  resolve(repoRoot, "platforms/windows/apps/desktop/src/renderer/app/desktop-model.tsx")
]);
const settings = readFirstExisting([
  resolve(here, "../renderer/app/SettingsWorkspace.tsx"),
  resolve(repoRoot, "shared/apps/desktop/src/renderer/app/SettingsWorkspace.tsx")
]);
const menu = readFirstExisting([
  resolve(here, "../renderer/app/LocalFileContextMenu.tsx"),
  resolve(repoRoot, "shared/apps/desktop/src/renderer/app/LocalFileContextMenu.tsx")
]);
const styles = readFirstExisting([
  resolve(here, "../renderer/styles.css"),
  resolve(repoRoot, "shared/apps/desktop/src/renderer/styles.css")
]);
const { resolveSystemTools } = await import(new URL("./system-tool-policy.ts", import.meta.url).href);

test(`${CASE_ID} resolves the installed executable used for the system icon`, () => {
  assert.match(policy, /executable:\s*command/);
  const tools = resolveSystemTools({
    platform: "win32",
    env: { LOCALAPPDATA: "C:/Users/test/AppData/Local" },
    fileExists: (path: string) => path.endsWith("Microsoft VS Code\\Code.exe") || path.endsWith("System32\\notepad.exe"),
    runCommand: () => ({ status: 1, stdout: "" })
  });
  const vscode = tools.find((tool: { id: string }) => tool.id === "vscode");
  const notepad = tools.find((tool: { id: string }) => tool.id === "notepad");
  const missing = tools.find((tool: { id: string }) => tool.id === "chrome");
  assert.match(vscode.executable, /Code\.exe$/);
  assert.equal(vscode.available, true);
  assert.match(notepad.executable, /notepad\.exe$/);
  assert.equal(missing.available, false);
  assert.equal(missing.executable, "");
});

test(`${CASE_ID} reads the executable icon with getFileIcon and omits the path from settings`, () => {
  const reader = main.slice(main.indexOf("async function nativeFileIconDataUrl"), main.indexOf("async function presentSystemToolIcons"));
  assert.match(reader, /nativeFileIconCache/);
  assert.match(reader, /app\.getFileIcon\(key,\s*\{\s*size:\s*"normal"\s*\}\)/);
  assert.match(reader, /image\.isEmpty\(\)\s*\?\s*""\s*:\s*image\.toDataURL\(\)/);
  assert.match(reader, /nativeFileIconCache\.set\(key,\s*""\)/);

  const presenter = main.slice(main.indexOf("async function presentSystemToolIcons"), main.indexOf("const systemToolPolicyContext"));
  assert.match(presenter, /const \{\s*executable,\s*\.\.\.entry\s*\}\s*=\s*tool/);
  assert.match(presenter, /return iconUrl \? \{\s*\.\.\.entry,\s*iconUrl\s*\} : entry/);
  assert.doesNotMatch(presenter, /return \{[\s\S]*executable/);

  const ipcStart = main.indexOf("registerSystemIpcHandlers({");
  const ipc = main.slice(ipcStart, ipcStart + 700);
  assert.match(ipc, /getTools:\s*\(\)\s*=>\s*presentSystemToolIcons\(getSystemTools\(\)\.filter\(\(tool\)\s*=>\s*tool\.available\)\)/);
  assert.match(protocol, /iconUrl\?:\s*string/);
  assert.match(model, /iconUrl\?:\s*string/);
});

test(`${CASE_ID} shows the native icon in computer control and the open-with menu`, () => {
  assert.match(settings, /tool\.iconUrl[\s\S]{0,180}<img className="system-tool-icon" src=\{tool\.iconUrl\} alt="" \/>/);
  assert.match(settings, /system-tool-menu-icon system-tool-fallback \$\{tool\.kind\}/);
  assert.match(settings, /<p>\{systemToolKindLabel\(tool\.kind\)\}<\/p>/);
  assert.doesNotMatch(settings, /systemToolKindLabel\(tool\.kind\)\} · \{tool\.icon\}/);

  assert.match(menu, /tool\.iconUrl[\s\S]{0,180}<img className="system-tool-icon" src=\{tool\.iconUrl\} alt="" \/>/);
  assert.match(menu, /system-tool-menu-icon \$\{tool\.kind\}/);

  assert.match(styles, /\.system-tool-icon\s*\{/);
  assert.match(styles, /\.system-tool-main\s*\{/);
  assert.match(styles, /grid-template-columns:\s*32px/);
});
