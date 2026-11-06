"use strict";

const { DAILY_XP_CAP, MAX_XP, applyGrowth, formFromLevel, levelFromXp } = require("../server/growth");

const MIN_TICK_MS = 45 * 1000;
const MAX_TICK_MS = 90 * 1000;
const CARE_CLAMP_PER_MIN = 8;
const COUPLE_MIN_LEVEL = 18;

function shanghaiDateKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}

function clampCare(current, hinted, minutes = 1) {
  const cur = Number(current);
  const next = Number(hinted);
  if (!Number.isFinite(next)) return cur;
  const maxDelta = CARE_CLAMP_PER_MIN * Math.max(1, minutes);
  return Math.max(0, Math.min(100, Math.round(Math.max(cur - maxDelta, Math.min(cur + maxDelta, next)))));
}

function careMult(input) {
  const occupancy = String(input?.occupancy || "idle");
  const hunger = Number(input?.hunger);
  const health = Number(input?.health);
  const ailments = Array.isArray(input?.ailments) ? input.ailments : [];
  if (occupancy === "dead") return 0;
  if (health < 20 || ailments.length) return 0.2;
  if (hunger < 28) return 0.3;
  if (hunger >= 92) return 0.5;
  let mult = 1;
  if (input?.stapleOk) mult *= 1.1;
  return Math.min(1.1, mult);
}

function baseXpPerTick(level) {
  return Number(level) <= 12 ? 2 : 1;
}

function evaluateCoupleInvite(level) {
  const n = Math.max(1, Math.round(Number(level) || 1));
  if (n < COUPLE_MIN_LEVEL) {
    return { ok: false, error: "PET_LEVEL_LOW", message: "18 级后才可以交往情侣" };
  }
  return { ok: true };
}

function applyHeartbeat(input) {
  const now = input.now instanceof Date ? input.now : new Date(input.now || Date.now());
  const last = input.lastHeartbeatAt ? new Date(input.lastHeartbeatAt) : null;
  const occupancy = String(input.occupancy || "idle");
  const ignoredClientXp = Number(input.clientXp);
  void ignoredClientXp;
  let reason = "tick";
  let ticks = 0;
  if (!last || Number.isNaN(last.getTime())) {
    reason = "first";
  } else {
    const delta = now.getTime() - last.getTime();
    if (delta < MIN_TICK_MS) reason = "too_fast";
    else if (delta > MAX_TICK_MS) reason = "gap";
    else ticks = 1;
  }
  if (occupancy === "dead") {
    ticks = 0;
    if (reason === "tick") reason = "dead";
  }
  const hunger = Number.isFinite(Number(input.hunger)) ? Number(input.hunger) : 70;
  const health = Number.isFinite(Number(input.health)) ? Number(input.health) : 88;
  const mult = careMult({
    occupancy,
    hunger,
    health,
    ailments: input.ailments,
    stapleOk: Boolean(input.stapleOk)
  });
  const currentXp = Math.max(0, Math.round(Number(input.growthXp) || 0));
  const level = levelFromXp(currentXp);
  const incoming = ticks ? Math.floor(baseXpPerTick(level) * mult) : 0;
  const grown = applyGrowth({
    growthXp: currentXp,
    growthXpDay: input.dailyXp,
    growthXpDayAt: input.dailyXpAt
  }, incoming, now);
  return {
    accepted: reason === "tick" && ticks === 1,
    reason,
    ticks,
    careMult: mult,
    applied: grown.applied,
    growthXp: grown.growthXp,
    growthLevel: grown.level,
    dailyXp: grown.growthXpDay,
    dailyXpAt: grown.growthXpDayAt,
    form: grown.form,
    leveled: grown.leveled,
    evolved: grown.evolved,
    occupancy,
    serverTime: now.toISOString(),
    coupleAllowed: grown.level >= COUPLE_MIN_LEVEL
  };
}

module.exports = {
  MIN_TICK_MS,
  MAX_TICK_MS,
  DAILY_XP_CAP,
  COUPLE_MIN_LEVEL,
  shanghaiDateKey,
  clampCare,
  careMult,
  baseXpPerTick,
  evaluateCoupleInvite,
  applyHeartbeat
};
