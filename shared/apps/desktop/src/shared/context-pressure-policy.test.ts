import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_ACTIVE_REQUEST_BYTES,
  SUMMARIZER_INPUT_MAX_CHARS,
  compactionTriggerTokens,
  estimateSerializedRequestBytes,
  projectSummarizerInput,
  softTrimText
} from "./context-pressure-policy.ts";

test("compaction trigger follows OpenClaw min(75%, window-reserve)", () => {
  assert.equal(compactionTriggerTokens(128_000), 96_000);
  assert.equal(compactionTriggerTokens(1_000_000), 750_000);
});

test("serialized byte estimate and summarizer projection stay within budgets", () => {
  assert.ok(estimateSerializedRequestBytes(["a".repeat(10_000)]) >= 10_000);
  assert.ok(MAX_ACTIVE_REQUEST_BYTES >= 280_000);
  const projected = projectSummarizerInput(
    Array.from({ length: 40 }, (_, index) => ({
      role: "user",
      content: `block-${index}-` + "y".repeat(8_000)
    })),
    SUMMARIZER_INPUT_MAX_CHARS
  );
  const totalChars = projected.reduce((sum, message) => sum + String(message.content ?? "").length, 0);
  assert.ok(totalChars <= SUMMARIZER_INPUT_MAX_CHARS + 200);
  assert.ok(softTrimText("h" + "m".repeat(10_000) + "t").includes("truncated"));
});
