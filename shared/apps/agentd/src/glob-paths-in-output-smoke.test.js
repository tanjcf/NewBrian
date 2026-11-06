/**
 * GLOB-PATHS-IN-OUTPUT-SMOKE-001
 * workspace.glob / workspace.search must put concrete filenames into `output`.
 * AgentLoop only forwards result.output to the model — a summary-only output
 * makes paths look "隐去", forcing a useless full-repo grep fallback.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createBuiltinToolRegistry } from "./tool-registry.js";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CASE_ID = "GLOB-PATHS-IN-OUTPUT-SMOKE-001";

const here = dirname(fileURLToPath(import.meta.url));

test(`${CASE_ID} toolMessage contract only forwards output (regression guard)`, () => {
  const candidates = [
    resolve(here, "./agent-loop.js"),
    resolve(here, "../../../../platforms/windows/apps/agentd/src/agent-loop.js"),
    resolve(here, "../../../../platforms/macos/common/apps/agentd/src/agent-loop.js"),
    resolve(here, "../../../../platforms/ubuntu/common/apps/agentd/src/agent-loop.js")
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  assert.ok(found, `${CASE_ID}: missing agent-loop.js`);
  const source = readFileSync(found, "utf8");
  assert.match(source, /function toolMessage\(/);
  assert.match(source, /output:\s*result\.output/);
  assert.doesNotMatch(source, /paths:\s*result\.paths/);
  assert.doesNotMatch(source, /hits:\s*result\.hits/);
});

test(`${CASE_ID} workspace.glob output lists filenames the model can read`, async () => {
  const root = mkdtempSync(join(tmpdir(), "newbrain-glob-output-"));
  try {
    mkdirSync(join(root, "pet", "doc"), { recursive: true });
    writeFileSync(join(root, "pet", "doc", "00-总览.md"), "# 宠物总览\n", "utf8");
    writeFileSync(join(root, "pet", "doc", "README.md"), "# pet readme\n", "utf8");
    const result = await createBuiltinToolRegistry().invoke("workspace.glob", {
      pattern: "**/*.md",
      path: "pet/doc"
    }, { workspacePath: root, shellEnv: {} });
    assert.equal(result.ok, true);
    assert.match(result.output, /Found 2 paths/);
    assert.match(result.output, /pet\/doc\/00-总览\.md/);
    assert.match(result.output, /pet\/doc\/README\.md/);
    assert.ok(result.output.indexOf("00-总览.md") > result.output.indexOf("Found 2 paths"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test(`${CASE_ID} workspace.search output lists hit paths`, async () => {
  const root = mkdtempSync(join(tmpdir(), "newbrain-search-output-"));
  try {
    mkdirSync(join(root, "pet", "doc"), { recursive: true });
    writeFileSync(join(root, "pet", "doc", "05-经济与商店.md"), "宠物商店与金币\n", "utf8");
    const result = await createBuiltinToolRegistry().invoke("workspace.search", {
      query: "宠物",
      path: "pet/doc"
    }, { workspacePath: root, shellEnv: {} });
    assert.equal(result.ok, true);
    assert.match(result.output, /Found 1 hits/);
    assert.match(result.output, /pet\/doc\/05-经济与商店\.md/);
    assert.match(result.output, /宠物/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
