/**
 * OUTSIDE-WORKSPACE-SEARCH-SMOKE-001
 * Outside-workspace read/search must ask (approval UI), not hard-deny.
 * After approval, grep/glob/read must inspect the outside path successfully.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { globWorkspaceFiles, grepWorkspaceFiles } from "./workspace-search.js";
import { readWorkspaceFile } from "./workspace-fs.js";

export const CASE_ID = "OUTSIDE-WORKSPACE-SEARCH-SMOKE-001";

const here = dirname(fileURLToPath(import.meta.url));
const workspace = process.platform === "win32" ? "G:\\workspace" : "/workspace";
const outsideSample = process.platform === "win32"
  ? "I:\\G盘迁移备份\\workrpase\\BRAIN\\pet\\doc"
  : "/tmp/pet-doc";

async function loadPolicyEngine() {
  const candidates = [
    resolve(here, "./policy-engine.js"),
    resolve(here, "../../../../platforms/windows/apps/agentd/src/policy-engine.js"),
    resolve(here, "../../../../platforms/macos/common/apps/agentd/src/policy-engine.js"),
    resolve(here, "../../../../platforms/ubuntu/common/apps/agentd/src/policy-engine.js")
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(`${CASE_ID}: missing policy-engine.js (looked in ${candidates.join(" | ")})`);
  }
  const mod = await import(pathToFileURL(found).href);
  return mod.PolicyEngine;
}

test(`${CASE_ID} asks before searching or reading outside the attached workspace`, async () => {
  const PolicyEngine = await loadPolicyEngine();
  const engine = new PolicyEngine();
  for (const toolName of ["workspace.grep", "workspace.glob", "workspace.search", "workspace.read"]) {
    const decision = engine.evaluate({
      toolName,
      arguments: { path: outsideSample, pattern: "总览" },
      descriptor: { kind: "read", risk: "low", requiresApproval: false },
      workspacePath: workspace,
      permissionMode: "approval"
    });
    assert.equal(decision.decision, "ask", toolName);
    assert.equal(decision.ruleId, "workspace-boundary-read-ask", toolName);
    assert.match(decision.reason, /工作区外|确认/);
  }
});

test(`${CASE_ID} still denies outside-workspace writes`, async () => {
  const PolicyEngine = await loadPolicyEngine();
  const decision = new PolicyEngine().evaluate({
    toolName: "workspace.write_file",
    arguments: { path: outsideSample, content: "blocked" },
    descriptor: { kind: "write", risk: "medium", requiresApproval: true },
    workspacePath: workspace,
    permissionMode: "approval"
  });
  assert.equal(decision.decision, "deny");
  assert.equal(decision.ruleId, "workspace-boundary");
});

test(`${CASE_ID} can grep/glob/read an absolute outside root after approval`, async () => {
  const attached = mkdtempSync(join(tmpdir(), "newbrain-attached-"));
  const outside = mkdtempSync(join(tmpdir(), "newbrain-outside-"));
  try {
    mkdirSync(join(outside, "doc"), { recursive: true });
    writeFileSync(join(outside, "doc", "00-总览.md"), "# 总览\n芯号与心跳\n", "utf8");

    const globbed = await globWorkspaceFiles(attached, {
      pattern: "**/*.md",
      searchPath: outside
    });
    assert.equal(globbed.outsideWorkspace, true);
    assert.ok(globbed.paths.some((item) => /00-总览\.md$/.test(item.replace(/\\/g, "/"))));

    const grepped = await grepWorkspaceFiles(attached, {
      pattern: "芯号",
      literal: true,
      searchPath: outside,
      glob: "*.md"
    });
    assert.equal(grepped.outsideWorkspace, true);
    assert.equal(grepped.matches.length, 1);

    const read = await readWorkspaceFile(attached, {
      path: join(outside, "doc", "00-总览.md")
    });
    assert.equal(read.ok, true);
    assert.match(read.content, /总览/);
  } finally {
    rmSync(attached, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});
