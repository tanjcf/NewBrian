import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  allocateBlankProjectPath,
  normalizeProjectDirectory,
  projectDirectoryAfterExistingFolder,
  suggestProjectDirectory
} from "./project-directory.ts";

export const CASE_ID = "PROJECT-DIRECTORY-SMOKE-001";

function readFirstExisting(candidates: string[]) {
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing source for ${CASE_ID}: ${candidates.join(" | ")}`);
  return readFileSync(found, "utf8");
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../../../../");
const preferences = readFirstExisting([
  resolve(here, "./desktop-preferences-config.ts"),
  resolve(repoRoot, "shared/apps/desktop/src/main/desktop-preferences-config.ts")
]);
const main = readFirstExisting([
  resolve(here, "./index.ts"),
  resolve(repoRoot, "platforms/windows/apps/desktop/src/main/index.ts")
]);
const core = readFirstExisting([
  resolve(here, "../renderer/app/useDesktopCore.tsx"),
  resolve(repoRoot, "platforms/windows/apps/desktop/src/renderer/app/useDesktopCore.tsx")
]);
const settingsUi = readFirstExisting([
  resolve(here, "../renderer/app/WorkspaceModules.tsx"),
  resolve(repoRoot, "shared/apps/desktop/src/renderer/app/WorkspaceModules.tsx")
]);

test(`${CASE_ID} suggests the directory that already holds the most projects`, () => {
  const suggested = suggestProjectDirectory([
    "I:\\py_workerposse\\量化交易",
    "I:\\py_workerposse\\课程",
    "C:\\Users\\me\\.newbrain\\projects\\old"
  ]);
  assert.equal(suggested.replace(/\\/g, "/").toLowerCase(), "i:/py_workerposse");
  assert.equal(normalizeProjectDirectory("projects"), "");
  assert.equal(normalizeProjectDirectory("  I:\\py_workerposse\\  "), "I:\\py_workerposse");
});

test(`${CASE_ID} refuses to create a project before a directory is chosen and suffixes collisions`, () => {
  assert.throws(
    () => allocateBlankProjectPath({ parentDirectory: "", name: "课程" }),
    /请先选择项目目录/
  );
  const created = allocateBlankProjectPath({
    parentDirectory: "I:\\py_workerposse",
    name: "课程.",
    reservedPaths: ["I:/py_workerposse/课程"],
    exists: (candidate) => candidate.replace(/\\/g, "/").endsWith("/课程")
  });
  assert.equal(created.replace(/\\/g, "/"), "I:/py_workerposse/课程-2");
});

test(`${CASE_ID} keeps the saved directory when an existing project folder is opened`, () => {
  assert.equal(
    projectDirectoryAfterExistingFolder("I:\\py_workerposse", "I:\\py_workerposse\\量化交易"),
    "I:\\py_workerposse"
  );
  const opener = core.slice(core.indexOf("async function addExistingProject"), core.indexOf("async function saveDesktopPreferences"));
  assert.match(opener, /title: "选择项目目录"/);
  assert.match(opener, /title: "选择现有项目文件夹"/);
  assert.match(opener, /defaultDirectory: directory/);
  assert.doesNotMatch(opener, /defaultDirectory:\s*path/);

  const creator = main.slice(main.indexOf("async function createBlankWorkspace"), main.indexOf("async function renameWorkspace"));
  assert.match(creator, /allocateBlankProjectPath/);
  assert.doesNotMatch(creator, /join\(workspaceStateRoot, "projects"/);
  assert.match(preferences, /defaultDirectory: normalizeProjectDirectory/);
  assert.match(settingsUi, /ensureProjectDirectory/);
  assert.match(settingsUi, /项目目录/);
  assert.match(settingsUi, /更改/);
});
