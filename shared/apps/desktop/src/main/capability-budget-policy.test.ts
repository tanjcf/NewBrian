import assert from "node:assert/strict";
import test from "node:test";

const {
  DEFAULT_CAPABILITY_BUDGET,
  applyPromptCapabilityBudget,
  recallMemoryLimit
} = await import(new URL("./capability-budget-policy.ts", import.meta.url).href);

test("recallMemoryLimit matches the published capability budget", () => {
  assert.equal(recallMemoryLimit(), DEFAULT_CAPABILITY_BUDGET.memoryRecallCount);
  assert.equal(recallMemoryLimit(3), 3);
});

test("prompt budget compresses extra memories and oversized skill inject", () => {
  const result = applyPromptCapabilityBudget({
    memories: Array.from({ length: 12 }, (_, index) => ({ scope: "project", summary: `m${index}` })),
    skillInjectText: "技能".repeat(20_000)
  });
  assert.equal(result.memories.length, DEFAULT_CAPABILITY_BUDGET.memoryRecallCount);
  assert.equal(result.compressedSkill, true);
  assert.equal(result.action, "compress");
});
