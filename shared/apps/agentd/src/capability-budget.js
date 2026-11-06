/**
 * Capability Budget (P2): explicit per-turn limits for Skill inject, tool
 * catalog width, memory recall, spawn, and high-risk operations.
 *
 * Over-budget order (R5): compress disclosure → consider delegate → degrade.
 */

export const DEFAULT_CAPABILITY_BUDGET = Object.freeze({
  /** UTF-8 bytes of Skill bodies injected into the prompt. */
  skillInjectBytes: 24_000,
  /** Deferred catalog rows shown inside tools.resolve description. */
  toolCatalogWidth: 40,
  /** Memory records recalled into the prompt. Matches current searchMemories(limit: 5). */
  memoryRecallCount: 5,
  /** OC-12: children per parent. */
  maxSpawnChildren: 3,
  maxSpawnDepth: 1,
  /** High/critical tool executions this turn. */
  highRiskOps: 8
});

export function utf8Bytes(value) {
  const text = value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
  return new TextEncoder().encode(text).length;
}

export function resolveCapabilityBudget(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const pick = (key, fallback) => {
    const parsed = Math.floor(Number(source[key]));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  return {
    skillInjectBytes: pick("skillInjectBytes", DEFAULT_CAPABILITY_BUDGET.skillInjectBytes),
    toolCatalogWidth: pick("toolCatalogWidth", DEFAULT_CAPABILITY_BUDGET.toolCatalogWidth),
    memoryRecallCount: pick("memoryRecallCount", DEFAULT_CAPABILITY_BUDGET.memoryRecallCount),
    maxSpawnChildren: pick("maxSpawnChildren", DEFAULT_CAPABILITY_BUDGET.maxSpawnChildren),
    maxSpawnDepth: pick("maxSpawnDepth", DEFAULT_CAPABILITY_BUDGET.maxSpawnDepth),
    highRiskOps: pick("highRiskOps", DEFAULT_CAPABILITY_BUDGET.highRiskOps)
  };
}

export function isHighRiskTool(descriptor) {
  const risk = String(descriptor?.risk || "").trim().toLowerCase();
  return risk === "high" || risk === "critical";
}

/**
 * Decide the R5 over-budget action.
 * @returns {{ action: "ok" | "compress" | "delegate" | "degrade", reasons: string[] }}
 */
export function applyOverBudgetPolicy(usage, limits = DEFAULT_CAPABILITY_BUDGET) {
  const resolved = resolveCapabilityBudget(limits);
  const reasons = [];
  const skillBytes = Math.max(0, Number(usage?.skillInjectBytes) || 0);
  const catalogWidth = Math.max(0, Number(usage?.toolCatalogWidth) || 0);
  const memoryCount = Math.max(0, Number(usage?.memoryRecallCount) || 0);
  const spawnCount = Math.max(0, Number(usage?.spawnCount) || 0);
  const spawnDepth = Math.max(0, Number(usage?.spawnDepth) || 0);
  const highRiskOps = Math.max(0, Number(usage?.highRiskOps) || 0);
  const contextNearOverflow = usage?.contextNearOverflow === true;

  if (skillBytes > resolved.skillInjectBytes) reasons.push("skill_inject_bytes");
  if (catalogWidth > resolved.toolCatalogWidth) reasons.push("tool_catalog_width");
  if (memoryCount > resolved.memoryRecallCount) reasons.push("memory_recall_count");

  const disclosureOver = reasons.length > 0;
  const spawnOver = spawnCount > resolved.maxSpawnChildren || spawnDepth > resolved.maxSpawnDepth;
  const riskOver = highRiskOps > resolved.highRiskOps;

  if (riskOver) reasons.push("high_risk_ops");
  if (spawnOver) reasons.push(spawnDepth > resolved.maxSpawnDepth ? "spawn_depth" : "spawn_children");

  if (!disclosureOver && !spawnOver && !riskOver && !contextNearOverflow) {
    return { action: "ok", reasons };
  }
  if (disclosureOver && !spawnOver && !riskOver && !contextNearOverflow) {
    return { action: "compress", reasons };
  }
  if (contextNearOverflow && !riskOver) {
    return { action: "delegate", reasons: [...reasons, "context_near_overflow"] };
  }
  return { action: "degrade", reasons };
}

export function truncateUtf8(text, maxBytes) {
  const value = String(text ?? "");
  const limit = Math.max(0, Math.floor(Number(maxBytes) || 0));
  const encoded = new TextEncoder().encode(value);
  if (encoded.length <= limit) return value;
  if (limit === 0) return "";
  let end = limit;
  while (end > 0 && (encoded[end] & 0xc0) === 0x80) end -= 1;
  return new TextDecoder("utf-8", { fatal: false }).decode(encoded.slice(0, end));
}

export function compressDisclosure(input = {}, limits = DEFAULT_CAPABILITY_BUDGET) {
  const resolved = resolveCapabilityBudget(limits);
  const memories = Array.isArray(input.memories) ? input.memories.slice(0, resolved.memoryRecallCount) : [];
  let skillInjectText = String(input.skillInjectText || "");
  let compressedSkill = false;
  if (utf8Bytes(skillInjectText) > resolved.skillInjectBytes) {
    skillInjectText = truncateUtf8(skillInjectText, resolved.skillInjectBytes);
    compressedSkill = true;
  }
  const catalog = Array.isArray(input.deferredCatalog)
    ? input.deferredCatalog.slice(0, resolved.toolCatalogWidth)
    : [];
  return {
    memories,
    skillInjectText,
    deferredCatalog: catalog,
    compressedSkill,
    limits: resolved
  };
}

export function measureCapabilityUsage(input = {}) {
  const residentSchemaBytes = Math.max(0, Number(input.residentSchemaBytes) || utf8Bytes(input.residentTools));
  const deferredCatalogBytes = Math.max(0, Number(input.deferredCatalogBytes) || utf8Bytes(input.deferredCatalog));
  const skillInjectBytes = Math.max(0, Number(input.skillInjectBytes) || utf8Bytes(input.skillInjectText));
  const totalToolSurfaceBytes = residentSchemaBytes + deferredCatalogBytes;
  return {
    skillInjectBytes,
    residentToolCount: Math.max(0, Number(input.residentToolCount) || 0),
    deferredToolCount: Math.max(0, Number(input.deferredToolCount) || 0),
    residentSchemaBytes,
    deferredCatalogBytes,
    toolSchemaShare: totalToolSurfaceBytes > 0
      ? Number((residentSchemaBytes / totalToolSurfaceBytes).toFixed(4))
      : 0,
    memoryRecallCount: Math.max(0, Number(input.memoryRecallCount) || 0),
    spawnCount: Math.max(0, Number(input.spawnCount) || 0),
    highRiskOps: Math.max(0, Number(input.highRiskOps) || 0),
    delegatedThisTurn: input.delegatedThisTurn === true
  };
}

export function createCapabilityBudgetTracker(input = {}) {
  const limits = resolveCapabilityBudget(input.limits || input);
  const usage = input.usage && typeof input.usage === "object" ? input.usage : {};
  const state = {
    highRiskOps: Math.max(0, Math.floor(Number(usage.highRiskOps) || 0)),
    spawnCount: Math.max(0, Math.floor(Number(usage.spawnCount) || 0)),
    logged: false
  };
  return {
    limits,
    snapshot() {
      return {
        limits: { ...limits },
        highRiskOps: state.highRiskOps,
        spawnCount: state.spawnCount
      };
    },
    noteHighRisk(descriptor) {
      if (!isHighRiskTool(descriptor)) return { allowed: true, remaining: limits.highRiskOps - state.highRiskOps };
      if (state.highRiskOps >= limits.highRiskOps) {
        return {
          allowed: false,
          remaining: 0,
          reason: `Capability budget: high-risk operations exhausted this turn (${limits.highRiskOps}). Finish with lower-risk tools or explain the limit.`
        };
      }
      state.highRiskOps += 1;
      return { allowed: true, remaining: limits.highRiskOps - state.highRiskOps };
    },
    noteSpawn() {
      if (state.spawnCount >= limits.maxSpawnChildren) {
        return {
          allowed: false,
          remaining: 0,
          reason: `Capability budget: child spawn limit reached (${limits.maxSpawnChildren}).`
        };
      }
      state.spawnCount += 1;
      return { allowed: true, remaining: limits.maxSpawnChildren - state.spawnCount };
    },
    consumeLog() {
      if (state.logged) return false;
      state.logged = true;
      return true;
    }
  };
}
