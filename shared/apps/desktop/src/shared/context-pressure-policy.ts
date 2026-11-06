/**
 * Shared OpenClaw/Cursor-style context pressure knobs used by main compaction
 * and the Composer context meter. Keep these values identical across layers.
 */

/** Fallback when catalog does not publish max_context (Cursor-like). */
export const FALLBACK_CONTEXT_WINDOW_TOKENS = 128_000;

/** @deprecated Prefer FALLBACK_CONTEXT_WINDOW_TOKENS; kept for meter display aliases. */
export const DEFAULT_CONTEXT_WINDOW_TOKENS = FALLBACK_CONTEXT_WINDOW_TOKENS;

/** OpenClaw client-maintenance style compaction ratio. */
export const COMPACTION_THRESHOLD_RATIO = 0.75;

/** Soft tool-pruning pressure (OpenClaw contextPruning softTrim). */
export const SOFT_PRUNE_RATIO = 0.35;

/** Hard tool-clear pressure (OpenClaw contextPruning hardClear). */
export const HARD_CLEAR_RATIO = 0.5;

/** OpenClaw-style recent tail kept verbatim around the summary. */
export const KEEP_RECENT_TOKENS = 20_000;

/** Soft-trim: results larger than this keep head+tail. */
export const SOFT_TRIM_MIN_CHARS = 4_000;
export const SOFT_TRIM_HEAD_CHARS = 1_500;
export const SOFT_TRIM_TAIL_CHARS = 1_500;

/** Keep the newest N tool results fuller before pruning older ones. */
export const KEEP_RECENT_FULL_TOOL_RESULTS = 2;

/** Soft cap after soft-trim for structured prune helpers. */
export const PRUNED_TOOL_RESULT_MAX_CHARS = SOFT_TRIM_MIN_CHARS;

/** Hard-clear placeholder (OpenClaw default). */
export const HARD_CLEARED_TOOL_PLACEHOLDER = "[Old tool result content cleared]";

/** Request UTF-8 soft cap (messages+tools+system estimate). */
export const MAX_ACTIVE_REQUEST_BYTES = 280_000;

/** Summarizer input character budget (OpenClaw). */
export const SUMMARIZER_INPUT_MAX_CHARS = 160_000;

/** Minimum characters of prunable tool content before hard-clear is worthwhile. */
export const MIN_PRUNABLE_TOOL_CHARS = 50_000;

/**
 * Normalize an explicit context window for pressure math.
 * Values below 100 are treated as missing and fall back to 128k.
 * Synthetic windows (e.g. unit tests) may be smaller than a real model window.
 */
export function effectiveContextWindow(modelContextWindow?: number): number {
  const parsed = Math.floor(Number(modelContextWindow));
  if (Number.isFinite(parsed) && parsed >= 100) return parsed;
  return FALLBACK_CONTEXT_WINDOW_TOKENS;
}

/**
 * OpenClaw client maintenance: min(75% of window, window − reserve).
 * When the window is at or below the reserve, use 75% only.
 */
export function compactionTriggerTokens(modelContextWindow?: number): number {
  const windowTokens = effectiveContextWindow(modelContextWindow);
  const byRatio = Math.floor(windowTokens * COMPACTION_THRESHOLD_RATIO);
  if (windowTokens <= KEEP_RECENT_TOKENS) return Math.max(1, byRatio);
  return Math.min(byRatio, windowTokens - KEEP_RECENT_TOKENS);
}

export function softPruneTriggerTokens(modelContextWindow?: number): number {
  return Math.floor(effectiveContextWindow(modelContextWindow) * SOFT_PRUNE_RATIO);
}

export function hardClearTriggerTokens(modelContextWindow?: number): number {
  return Math.floor(effectiveContextWindow(modelContextWindow) * HARD_CLEAR_RATIO);
}

export function shouldCompactByTokenCount(
  estimatedTokens: number,
  modelContextWindow?: number
): boolean {
  return estimatedTokens >= compactionTriggerTokens(modelContextWindow);
}

export function shouldCompactByRequestBytes(estimatedBytes: number): boolean {
  return estimatedBytes >= MAX_ACTIVE_REQUEST_BYTES;
}

export function isHardContextLimit(
  estimatedTokens: number,
  modelContextWindow?: number
): boolean {
  return estimatedTokens >= effectiveContextWindow(modelContextWindow);
}

/** Character heuristic close to Cursor/Codex local estimates (~4 chars/token). */
export function estimateTextTokens(value: unknown): number {
  if (value == null) return 0;
  let text = "";
  if (typeof value === "string") text = value;
  else {
    try {
      text = JSON.stringify(value) ?? "";
    } catch {
      text = String(value);
    }
  }
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

function utf8ByteLength(text: string): number {
  if (typeof Buffer !== "undefined") return Buffer.byteLength(text, "utf8");
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length;
  return text.length;
}

export function estimateSerializedRequestBytes(parts: unknown[]): number {
  let total = 0;
  for (const part of parts) {
    if (part == null) continue;
    if (typeof part === "string") {
      total += utf8ByteLength(part);
      continue;
    }
    try {
      total += utf8ByteLength(JSON.stringify(part) ?? "");
    } catch {
      total += utf8ByteLength(String(part));
    }
  }
  return total;
}

/** OpenClaw softTrim: keep head and tail with an ellipsis marker. */
export function softTrimText(
  text: string,
  options?: { minChars?: number; headChars?: number; tailChars?: number }
): string {
  const minChars = Math.max(256, Math.floor(options?.minChars ?? SOFT_TRIM_MIN_CHARS));
  const headChars = Math.max(64, Math.floor(options?.headChars ?? SOFT_TRIM_HEAD_CHARS));
  const tailChars = Math.max(64, Math.floor(options?.tailChars ?? SOFT_TRIM_TAIL_CHARS));
  if (text.length <= minChars) return text;
  const omitted = text.length - headChars - tailChars;
  if (omitted <= 0) return text;
  return `${text.slice(0, headChars)}\n…[truncated ${omitted} chars for context budget]…\n${text.slice(-tailChars)}`;
}

/** Prefer the live model window; never let a stale larger persisted window inflate the budget. */
export function resolveLiveContextWindow(input: {
  modelMaxContext?: number;
  persistedWindow?: number;
}): number {
  const parsedLive = Math.floor(Number(input.modelMaxContext));
  const live = Number.isFinite(parsedLive) && parsedLive >= 8_000
    ? parsedLive
    : FALLBACK_CONTEXT_WINDOW_TOKENS;
  const persisted = Math.floor(Number(input.persistedWindow));
  if (Number.isFinite(persisted) && persisted >= 8_000) {
    return Math.min(persisted, live);
  }
  return live;
}

/** Bound summarizer conversation input to OpenClaw's character budget. */
export function projectSummarizerInput<T extends { content?: string }>(
  messages: T[],
  maxChars = SUMMARIZER_INPUT_MAX_CHARS
): T[] {
  const budget = Math.max(4_000, Math.floor(maxChars));
  let used = 0;
  const selected: T[] = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    const content = String(message.content ?? "");
    if (!content) {
      selected.push(message);
      continue;
    }
    if (used >= budget) break;
    const remaining = budget - used;
    if (content.length <= remaining) {
      selected.push(message);
      used += content.length;
      continue;
    }
    selected.push({
      ...message,
      content: softTrimText(content.slice(-remaining), {
        minChars: Math.min(remaining, SOFT_TRIM_MIN_CHARS),
        headChars: Math.min(SOFT_TRIM_HEAD_CHARS, Math.floor(remaining / 2)),
        tailChars: Math.min(SOFT_TRIM_TAIL_CHARS, Math.floor(remaining / 2))
      })
    });
    break;
  }
  return selected.reverse();
}
