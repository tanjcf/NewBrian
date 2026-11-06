import assert from "node:assert/strict";
import test from "node:test";

const {
  DEFAULT_CONTEXT_WINDOW_TOKENS,
  FALLBACK_CONTEXT_WINDOW_TOKENS,
  HARD_CLEARED_TOOL_PLACEHOLDER,
  MAX_ACTIVE_REQUEST_BYTES,
  compactionThresholdTokens,
  compactionTriggerTokens,
  estimateRequestPressureBytes,
  estimateTextTokens,
  hardClearTriggerTokens,
  isContextOverflowError,
  needsCompactionMaintenance,
  pruneAgentMessagesForBudget,
  pruneThreadToolEvents,
  resolveLiveContextWindow,
  shouldCompactByRequestBytes,
  shouldCompactByTokenCount,
  softPruneTriggerTokens,
  softTrimText
} = await import(new URL("./context-budget-policy.ts", import.meta.url).href);

test("uses OpenClaw 75% / reserve compaction trigger and 128k fallback window", () => {
  assert.equal(FALLBACK_CONTEXT_WINDOW_TOKENS, 128_000);
  assert.equal(DEFAULT_CONTEXT_WINDOW_TOKENS, 128_000);
  assert.equal(compactionTriggerTokens(128_000), 96_000);
  assert.equal(compactionTriggerTokens(200_000), 150_000);
  assert.equal(compactionThresholdTokens(200_000), 150_000);
  assert.equal(softPruneTriggerTokens(128_000), 44_800);
  assert.equal(hardClearTriggerTokens(128_000), 64_000);
  assert.equal(shouldCompactByTokenCount(95_999, 128_000), false);
  assert.equal(shouldCompactByTokenCount(96_000, 128_000), true);
});

test("soft-trims with OpenClaw head/tail retention", () => {
  const text = `HEAD${"m".repeat(8_000)}TAIL`;
  const trimmed = softTrimText(text);
  assert.ok(trimmed.length < text.length);
  assert.ok(trimmed.startsWith("HEAD"));
  assert.ok(trimmed.endsWith("TAIL"));
  assert.match(trimmed, /truncated \d+ chars for context budget/);
});

test("byte soft cap triggers maintenance independently of token threshold", () => {
  assert.equal(shouldCompactByRequestBytes(MAX_ACTIVE_REQUEST_BYTES - 1), false);
  assert.equal(shouldCompactByRequestBytes(MAX_ACTIVE_REQUEST_BYTES), true);
  const bytes = estimateRequestPressureBytes({
    messages: [{ content: "x".repeat(300_000) }]
  });
  assert.ok(bytes >= MAX_ACTIVE_REQUEST_BYTES);
  assert.equal(needsCompactionMaintenance({
    estimatedTokens: 10_000,
    estimatedBytes: bytes,
    modelContextWindow: 200_000
  }), true);
});

test("526KB-class request must trigger compaction maintenance under 128k window", () => {
  // Incident body ~526KB ≈ 131k chars/4 tokens — above 96k trigger on 128k window.
  const estimatedTokens = estimateTextTokens("x".repeat(526_000));
  assert.ok(estimatedTokens >= 131_000);
  assert.equal(shouldCompactByTokenCount(estimatedTokens, 128_000), true);
  assert.equal(needsCompactionMaintenance({
    estimatedTokens,
    estimatedBytes: 526_000,
    modelContextWindow: 128_000
  }), true);
});

test("live model window is not inflated by a stale larger persisted window", () => {
  assert.equal(resolveLiveContextWindow({
    modelMaxContext: 128_000,
    persistedWindow: 200_000
  }), 128_000);
  assert.equal(resolveLiveContextWindow({
    modelMaxContext: 200_000,
    persistedWindow: 128_000
  }), 128_000);
  assert.equal(resolveLiveContextWindow({}), 128_000);
});

test("detects provider context overflow errors including 413", () => {
  assert.equal(isContextOverflowError(new Error("context_length_exceeded")), true);
  assert.equal(isContextOverflowError("maximum context length exceeded"), true);
  assert.equal(isContextOverflowError("request_too_large"), true);
  assert.equal(isContextOverflowError("HTTP 413 payload too large"), true);
  assert.equal(isContextOverflowError(new Error("tool not found")), false);
});

test("prunes older tool_result events while keeping recent ones fuller", () => {
  const events = Array.from({ length: 6 }, (_, index) => ({
    type: "tool_result",
    payload: { output: "z".repeat(12_000), index }
  }));
  const { events: pruned, pruned: count, mode } = pruneThreadToolEvents(events, {
    keepRecentFull: 2,
    maxChars: 500,
    mode: "soft"
  });
  assert.equal(mode, "soft");
  assert.ok(count >= 4);
  assert.ok(String(JSON.stringify(pruned[0].payload)).length < 12_000);
  assert.ok(String(pruned[5].payload.output).length >= 12_000);
});

test("hard-clears older tool events with OpenClaw placeholder", () => {
  const events = Array.from({ length: 5 }, (_, index) => ({
    type: "tool_result",
    payload: { output: "z".repeat(20_000), index }
  }));
  const { events: cleared, mode } = pruneThreadToolEvents(events, {
    keepRecentFull: 2,
    mode: "hard"
  });
  assert.equal(mode, "hard");
  assert.equal(cleared[0].payload.output, HARD_CLEARED_TOOL_PLACEHOLDER);
  assert.ok(String(cleared[4].payload.output).length >= 20_000);
});

test("prunes older tool messages in the agent loop without dropping pairs", () => {
  const messages = [
    { role: "user", content: "start" },
    { role: "assistant", content: "calling", toolCalls: [{ id: "1" }] },
    { role: "tool", toolCallId: "1", content: JSON.stringify({ output: "w".repeat(20_000) }) },
    { role: "user", content: "continue ".repeat(2_000) }
  ];
  const result = pruneAgentMessagesForBudget(messages, 8_000, {
    keepRecentTokens: 1_000,
    maxToolChars: 800,
    forceMode: "soft"
  });
  assert.equal(result.pruned, true);
  assert.equal(result.messages.length, 4);
  assert.equal(result.messages[2].role, "tool");
  assert.ok(String(result.messages[2].content).length < 20_000);
});

test("soft pressure can prune before the compaction trigger", () => {
  // Build ~40k tokens of old tool content under a 128k window (soft@35%=44800).
  const messages = [
    { role: "user", content: "start" },
    { role: "assistant", content: "call", toolCalls: [{ id: "1" }] },
    { role: "tool", toolCallId: "1", content: "t".repeat(180_000) },
    { role: "assistant", content: "call2", toolCalls: [{ id: "2" }] },
    { role: "tool", toolCallId: "2", content: "u".repeat(20_000) }
  ];
  const estimated = messages.reduce((sum, message) => sum + estimateTextTokens(message.content) + 4, 0);
  assert.ok(estimated >= softPruneTriggerTokens(128_000));
  assert.ok(estimated < compactionTriggerTokens(128_000));
  const result = pruneAgentMessagesForBudget(messages, 128_000, {
    keepRecentTokens: 8_000,
    maxToolChars: 4_000
  });
  assert.equal(result.mode, "soft");
  assert.equal(result.pruned, true);
});
