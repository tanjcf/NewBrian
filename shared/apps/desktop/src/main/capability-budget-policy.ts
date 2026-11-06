/**
 * Desktop prompt-side Capability Budget (P2). Runtime tool-surface limits live
 * in agentd; this module applies the same caps to memories and Skill inject.
 */
export {
  DEFAULT_CAPABILITY_BUDGET,
  applyOverBudgetPolicy,
  compressDisclosure,
  measureCapabilityUsage,
  utf8Bytes
} from "../../../agentd/src/capability-budget.js";

import {
  DEFAULT_CAPABILITY_BUDGET,
  applyOverBudgetPolicy,
  compressDisclosure,
  utf8Bytes
} from "../../../agentd/src/capability-budget.js";

export function recallMemoryLimit(limit?: number) {
  const parsed = Math.floor(Number(limit));
  if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  return DEFAULT_CAPABILITY_BUDGET.memoryRecallCount;
}

export function applyPromptCapabilityBudget(input: {
  memories?: Array<{ scope: string; summary: string }>;
  skillInjectText?: string;
  deferredCatalog?: Array<{ name: string; description?: string }>;
  contextNearOverflow?: boolean;
}) {
  const compressed = compressDisclosure({
    memories: input.memories ?? [],
    skillInjectText: input.skillInjectText ?? "",
    deferredCatalog: input.deferredCatalog ?? []
  });
  const policy = applyOverBudgetPolicy({
    skillInjectBytes: utf8Bytes(input.skillInjectText ?? ""),
    toolCatalogWidth: (input.deferredCatalog ?? []).length,
    memoryRecallCount: (input.memories ?? []).length,
    contextNearOverflow: input.contextNearOverflow === true
  });
  return {
    ...compressed,
    action: policy.action,
    reasons: policy.reasons
  };
}
