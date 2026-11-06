/**
 * Context budget helpers aligned with Composer context-meter (chars/4) and
 * OpenClaw/Codex compaction: pressure-based tool pruning, summary compaction,
 * and provider overflow recovery.
 */

export {
  COMPACTION_THRESHOLD_RATIO,
  DEFAULT_CONTEXT_WINDOW_TOKENS,
  FALLBACK_CONTEXT_WINDOW_TOKENS,
  HARD_CLEARED_TOOL_PLACEHOLDER,
  HARD_CLEAR_RATIO,
  KEEP_RECENT_FULL_TOOL_RESULTS,
  KEEP_RECENT_TOKENS,
  MAX_ACTIVE_REQUEST_BYTES,
  MIN_PRUNABLE_TOOL_CHARS,
  PRUNED_TOOL_RESULT_MAX_CHARS,
  SOFT_PRUNE_RATIO,
  SOFT_TRIM_HEAD_CHARS,
  SOFT_TRIM_MIN_CHARS,
  SOFT_TRIM_TAIL_CHARS,
  SUMMARIZER_INPUT_MAX_CHARS,
  compactionTriggerTokens,
  effectiveContextWindow,
  estimateSerializedRequestBytes,
  estimateTextTokens,
  hardClearTriggerTokens,
  isHardContextLimit,
  projectSummarizerInput,
  resolveLiveContextWindow,
  shouldCompactByRequestBytes,
  shouldCompactByTokenCount,
  softPruneTriggerTokens,
  softTrimText
} from "../shared/context-pressure-policy.ts";

import {
  FALLBACK_CONTEXT_WINDOW_TOKENS,
  HARD_CLEARED_TOOL_PLACEHOLDER,
  KEEP_RECENT_FULL_TOOL_RESULTS,
  KEEP_RECENT_TOKENS,
  MAX_ACTIVE_REQUEST_BYTES,
  MIN_PRUNABLE_TOOL_CHARS,
  PRUNED_TOOL_RESULT_MAX_CHARS,
  SOFT_TRIM_HEAD_CHARS,
  SOFT_TRIM_TAIL_CHARS,
  compactionTriggerTokens,
  effectiveContextWindow,
  estimateSerializedRequestBytes,
  estimateTextTokens,
  hardClearTriggerTokens,
  shouldCompactByTokenCount,
  softPruneTriggerTokens,
  softTrimText
} from "../shared/context-pressure-policy.ts";

/** @deprecated Use compactionTriggerTokens; retained for older call sites. */
export function compactionThresholdTokens(modelContextWindow = FALLBACK_CONTEXT_WINDOW_TOKENS) {
  return compactionTriggerTokens(modelContextWindow);
}

const OVERFLOW_RE = /context[_\s-]?length|maximum context|context window|too many tokens|prompt is too long|request_too_large|input is too long|input exceeds|max[_\s-]?tokens|token limit|exceeds? (?:the )?(?:maximum|model) (?:context|input)|payload too large|entity too large|\b413\b/i;

export function isContextOverflowError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return OVERFLOW_RE.test(message);
}

function pruneToolPayloadValue(value: unknown, maxChars: number): unknown {
  if (typeof value === "string") return softTrimText(value, { minChars: maxChars });
  if (value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => pruneToolPayloadValue(item, maxChars));
  }
  const record = value as Record<string, unknown>;
  const next: Record<string, unknown> = { ...record };
  for (const key of ["output", "stdout", "stderr", "content", "text", "detail", "failureMessage"]) {
    if (typeof next[key] === "string") {
      next[key] = softTrimText(String(next[key]), { minChars: maxChars });
    }
  }
  if (next.result != null) next.result = pruneToolPayloadValue(next.result, maxChars);
  try {
    const encoded = JSON.stringify(next);
    if (encoded.length > maxChars * 2) {
      return {
        ok: next.ok,
        exitCode: next.exitCode,
        output: softTrimText(String(next.output ?? encoded), { minChars: maxChars }),
        pruned: true
      };
    }
  } catch {
    // keep structured prune
  }
  return next;
}

function hardClearToolPayloadValue(value: unknown): unknown {
  if (typeof value === "string") return HARD_CLEARED_TOOL_PLACEHOLDER;
  if (value == null || typeof value !== "object") return HARD_CLEARED_TOOL_PLACEHOLDER;
  if (Array.isArray(value)) return HARD_CLEARED_TOOL_PLACEHOLDER;
  const record = value as Record<string, unknown>;
  return {
    ok: record.ok,
    exitCode: record.exitCode,
    output: HARD_CLEARED_TOOL_PLACEHOLDER,
    pruned: true,
    hardCleared: true
  };
}

export type ToolPressureMode = "none" | "soft" | "hard";

export function resolveToolPressureMode(
  estimatedTokens: number,
  modelContextWindow = FALLBACK_CONTEXT_WINDOW_TOKENS,
  prunableToolChars = 0
): ToolPressureMode {
  if (
    estimatedTokens >= hardClearTriggerTokens(modelContextWindow)
    && prunableToolChars >= MIN_PRUNABLE_TOOL_CHARS
  ) {
    return "hard";
  }
  if (estimatedTokens >= softPruneTriggerTokens(modelContextWindow)) return "soft";
  return "none";
}

function measureToolPayloadChars(payload: unknown): number {
  try {
    return JSON.stringify(payload ?? "").length;
  } catch {
    return String(payload ?? "").length;
  }
}

/** Truncate older tool_result event payloads with OpenClaw soft/hard pressure. */
export function pruneThreadToolEvents<T extends { type?: string; payload?: Record<string, unknown> }>(
  events: T[],
  options?: {
    keepRecentFull?: number;
    maxChars?: number;
    mode?: ToolPressureMode;
    estimatedTokens?: number;
    modelContextWindow?: number;
  }
): { events: T[]; pruned: number; mode: ToolPressureMode } {
  const keepRecentFull = Math.max(0, Math.floor(options?.keepRecentFull ?? KEEP_RECENT_FULL_TOOL_RESULTS));
  const maxChars = Math.max(256, Math.floor(options?.maxChars ?? PRUNED_TOOL_RESULT_MAX_CHARS));
  const toolIndexes: number[] = [];
  for (let index = 0; index < events.length; index += 1) {
    if (events[index]?.type === "tool_result") toolIndexes.push(index);
  }
  if (!toolIndexes.length) {
    return { events, pruned: 0, mode: options?.mode ?? "none" };
  }

  let prunableChars = 0;
  const preserve = new Set(toolIndexes.slice(-keepRecentFull));
  for (const index of toolIndexes) {
    if (preserve.has(index)) continue;
    prunableChars += measureToolPayloadChars(events[index]?.payload);
  }

  const mode = options?.mode
    ?? resolveToolPressureMode(
      options?.estimatedTokens
        ?? estimateMessagesAndEventsTokens([], events),
      options?.modelContextWindow ?? FALLBACK_CONTEXT_WINDOW_TOKENS,
      prunableChars
    );
  if (mode === "none") return { events, pruned: 0, mode };

  let pruned = 0;
  const next = events.map((event, index) => {
    if (event?.type !== "tool_result" || preserve.has(index) || !event.payload) return event;
    const before = JSON.stringify(event.payload);
    const payload = (
      mode === "hard"
        ? hardClearToolPayloadValue(event.payload)
        : pruneToolPayloadValue(event.payload, maxChars)
    ) as Record<string, unknown>;
    const after = JSON.stringify(payload);
    if (after.length < before.length) pruned += 1;
    return { ...event, payload };
  });
  return { events: next, pruned, mode };
}

type LoopMessage = {
  role: string;
  content?: string;
  toolCallId?: string;
  name?: string;
  toolCalls?: unknown[];
};

/**
 * OpenClaw-style in-loop pruning: soft-trim at 35% pressure, hard-clear at 50%,
 * keep a recent token tail intact. Does not drop tool_call/tool_result pairs.
 */
export function pruneAgentMessagesForBudget<T extends LoopMessage>(
  messages: T[],
  modelContextWindow = FALLBACK_CONTEXT_WINDOW_TOKENS,
  options?: {
    keepRecentTokens?: number;
    maxToolChars?: number;
    forceMode?: ToolPressureMode;
  }
): { messages: T[]; pruned: boolean; estimatedTokens: number; mode: ToolPressureMode } {
  const windowTokens = effectiveContextWindow(modelContextWindow);
  const keepRecentTokens = Math.max(2_000, Math.floor(options?.keepRecentTokens ?? KEEP_RECENT_TOKENS));
  const maxToolChars = Math.max(256, Math.floor(options?.maxToolChars ?? PRUNED_TOOL_RESULT_MAX_CHARS));
  const estimate = (items: T[]) => items.reduce((sum, message) => sum + estimateTextTokens(message.content) + 4, 0);
  let estimatedTokens = estimate(messages);

  let prunableToolChars = 0;
  for (const message of messages) {
    if (message.role !== "tool") continue;
    prunableToolChars += String(message.content ?? "").length;
  }
  // Newest tool contents in the keep-recent tail are not "prunable" for hard-clear gating.
  // Approximate by leaving them out of the hard-clear eligibility via cutIndex below.

  const mode = options?.forceMode
    ?? resolveToolPressureMode(estimatedTokens, windowTokens, prunableToolChars);
  if (mode === "none") {
    return { messages, pruned: false, estimatedTokens, mode };
  }

  let usedFromEnd = 0;
  let cutIndex = messages.length;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const tokens = estimateTextTokens(messages[index].content) + 4;
    if (usedFromEnd + tokens > keepRecentTokens && cutIndex === messages.length) {
      cutIndex = index + 1;
    }
    usedFromEnd += tokens;
  }
  while (cutIndex < messages.length && messages[cutIndex]?.role === "tool") {
    cutIndex -= 1;
    if (cutIndex < 0) {
      cutIndex = 0;
      break;
    }
  }

  let pruned = false;
  const next = messages.map((message, index) => {
    if (index >= cutIndex) return message;
    if (message.role !== "tool") return message;
    const content = String(message.content ?? "");
    if (mode === "hard") {
      if (!content || content === HARD_CLEARED_TOOL_PLACEHOLDER) return message;
      pruned = true;
      return { ...message, content: HARD_CLEARED_TOOL_PLACEHOLDER };
    }
    if (content.length <= maxToolChars) return message;
    pruned = true;
    try {
      const parsed = JSON.parse(content);
      return { ...message, content: JSON.stringify(pruneToolPayloadValue(parsed, maxToolChars)) };
    } catch {
      return {
        ...message,
        content: softTrimText(content, {
          minChars: maxToolChars,
          headChars: SOFT_TRIM_HEAD_CHARS,
          tailChars: SOFT_TRIM_TAIL_CHARS
        })
      };
    }
  });
  estimatedTokens = estimate(next);
  return { messages: next, pruned, estimatedTokens, mode };
}

export function estimateMessagesAndEventsTokens(
  messages: Array<{ content?: string }>,
  events?: Array<{ type?: string; payload?: unknown }>
) {
  let total = messages.reduce((sum, message) => sum + estimateTextTokens(message.content) + 4, 0);
  for (const event of events ?? []) {
    if (event?.type === "tool_call" || event?.type === "tool_result") {
      total += estimateTextTokens(event.payload) + 4;
    }
  }
  return total;
}

/** Estimate request pressure including system prompt and tool schemas when provided. */
export function estimateRequestPressureTokens(input: {
  messages?: Array<{ content?: string }>;
  events?: Array<{ type?: string; payload?: unknown }>;
  systemPrompt?: string;
  tools?: unknown[];
}): number {
  let total = estimateMessagesAndEventsTokens(input.messages ?? [], input.events);
  total += estimateTextTokens(input.systemPrompt);
  for (const tool of input.tools ?? []) {
    total += estimateTextTokens(tool) + 24;
  }
  return total;
}

export function estimateRequestPressureBytes(input: {
  messages?: unknown[];
  events?: unknown[];
  systemPrompt?: string;
  tools?: unknown[];
}): number {
  return estimateSerializedRequestBytes([
    input.systemPrompt ?? "",
    ...(input.messages ?? []),
    ...(input.events ?? []),
    ...(input.tools ?? [])
  ]);
}

export function needsCompactionMaintenance(input: {
  estimatedTokens: number;
  estimatedBytes?: number;
  modelContextWindow?: number;
  force?: boolean;
}): boolean {
  if (input.force) return true;
  if (shouldCompactByTokenCount(input.estimatedTokens, input.modelContextWindow)) return true;
  if (typeof input.estimatedBytes === "number" && input.estimatedBytes >= MAX_ACTIVE_REQUEST_BYTES) {
    return true;
  }
  return false;
}
