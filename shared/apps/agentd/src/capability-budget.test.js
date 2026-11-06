import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_CAPABILITY_BUDGET,
  applyOverBudgetPolicy,
  compressDisclosure,
  createCapabilityBudgetTracker,
  measureCapabilityUsage,
  utf8Bytes
} from "./capability-budget.js";

test("over-budget policy compresses disclosure before delegate or degrade", () => {
  assert.deepEqual(applyOverBudgetPolicy({}), { action: "ok", reasons: [] });
  assert.equal(
    applyOverBudgetPolicy({ skillInjectBytes: DEFAULT_CAPABILITY_BUDGET.skillInjectBytes + 1 }).action,
    "compress"
  );
  assert.equal(
    applyOverBudgetPolicy({ contextNearOverflow: true }).action,
    "delegate"
  );
  assert.equal(
    applyOverBudgetPolicy({ highRiskOps: DEFAULT_CAPABILITY_BUDGET.highRiskOps + 1 }).action,
    "degrade"
  );
});

test("compressDisclosure trims memories, catalog width, and skill bytes", () => {
  const compressed = compressDisclosure({
    memories: [1, 2, 3, 4, 5, 6, 7],
    skillInjectText: "技能正文".repeat(8000),
    deferredCatalog: Array.from({ length: 80 }, (_, index) => ({ name: `mcp__t${index}` }))
  }, {
    ...DEFAULT_CAPABILITY_BUDGET,
    memoryRecallCount: 5,
    skillInjectBytes: 40,
    toolCatalogWidth: 3
  });
  assert.equal(compressed.memories.length, 5);
  assert.equal(compressed.deferredCatalog.length, 3);
  assert.equal(compressed.compressedSkill, true);
  assert.ok(utf8Bytes(compressed.skillInjectText) <= 40);
});

test("budget tracker blocks high-risk ops after the turn limit", () => {
  const tracker = createCapabilityBudgetTracker({ limits: { highRiskOps: 1 } });
  const first = tracker.noteHighRisk({ risk: "high" });
  const second = tracker.noteHighRisk({ risk: "critical" });
  const low = tracker.noteHighRisk({ risk: "low" });
  assert.equal(first.allowed, true);
  assert.equal(second.allowed, false);
  assert.match(second.reason, /high-risk operations exhausted/);
  assert.equal(low.allowed, true);
  assert.equal(tracker.snapshot().highRiskOps, 1);
});

test("usage metrics expose skill bytes and tool schema share", () => {
  const usage = measureCapabilityUsage({
    skillInjectText: "abc",
    residentToolCount: 2,
    deferredToolCount: 3,
    residentTools: [{ name: "workspace.read" }],
    deferredCatalog: [{ name: "mcp__demo__lookup" }]
  });
  assert.equal(usage.skillInjectBytes, 3);
  assert.equal(usage.residentToolCount, 2);
  assert.equal(usage.deferredToolCount, 3);
  assert.ok(usage.toolSchemaShare >= 0);
  assert.ok(usage.toolSchemaShare <= 1);
});
