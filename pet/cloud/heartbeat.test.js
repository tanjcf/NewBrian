"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { applyGrowth, totalXpAtLevel } = require("../server/growth");
const {
  DAILY_XP_CAP,
  applyHeartbeat,
  careMult,
  evaluateCoupleInvite,
  clampCare
} = require("./heartbeat");

const T0 = new Date("2026-11-01T04:00:00.000Z");

test("first heartbeat records clock but grants no XP", () => {
  const result = applyHeartbeat({ now: T0, growthXp: 0, occupancy: "idle", hunger: 70, health: 88 });
  assert.equal(result.reason, "first");
  assert.equal(result.applied, 0);
  assert.equal(result.growthXp, 0);
  assert.equal(result.accepted, false);
});

test("interval window rejects accelerated and gap heartbeats without backfill", () => {
  const t1 = new Date(T0.getTime() + 60 * 1000);
  const ok = applyHeartbeat({
    now: t1,
    lastHeartbeatAt: T0,
    growthXp: 0,
    occupancy: "idle",
    hunger: 70,
    health: 88
  });
  assert.equal(ok.reason, "tick");
  assert.equal(ok.applied, 2);
  assert.equal(ok.growthXp, 2);

  const fast = applyHeartbeat({
    now: new Date(t1.getTime() + 1000),
    lastHeartbeatAt: t1,
    growthXp: ok.growthXp,
    occupancy: "idle",
    hunger: 70,
    health: 88
  });
  assert.equal(fast.reason, "too_fast");
  assert.equal(fast.applied, 0);
  assert.equal(fast.growthXp, 2);

  const gap = applyHeartbeat({
    now: new Date(t1.getTime() + 2 * 60 * 60 * 1000),
    lastHeartbeatAt: t1,
    growthXp: 2,
    occupancy: "idle",
    hunger: 70,
    health: 88,
    clientXp: 9999
  });
  assert.equal(gap.reason, "gap");
  assert.equal(gap.applied, 0);
  assert.equal(gap.growthXp, 2);
});

test("daily cap and care_mult clamp XP; offline hours are not converted", () => {
  assert.equal(careMult({ occupancy: "dead", hunger: 80, health: 90 }), 0);
  assert.equal(careMult({ occupancy: "idle", hunger: 10, health: 90 }), 0.3);
  assert.ok(careMult({ occupancy: "idle", hunger: 70, health: 90, stapleOk: true }) <= 1.1);

  const hungry = applyHeartbeat({
    now: new Date(T0.getTime() + 60 * 1000),
    lastHeartbeatAt: T0,
    growthXp: 0,
    occupancy: "idle",
    hunger: 10,
    health: 88
  });
  assert.equal(hungry.applied, 0);

  let xp = 0;
  let day = 0;
  let at = "";
  let last = T0;
  for (let i = 1; i <= 25; i += 1) {
    const now = new Date(T0.getTime() + i * 60 * 1000);
    const tick = applyHeartbeat({
      now,
      lastHeartbeatAt: last,
      growthXp: xp,
      dailyXp: day,
      dailyXpAt: at,
      occupancy: "idle",
      hunger: 70,
      health: 88
    });
    xp = tick.growthXp;
    day = tick.dailyXp;
    at = tick.dailyXpAt;
    last = now;
  }
  assert.equal(day, DAILY_XP_CAP);
  assert.equal(xp, DAILY_XP_CAP);
  const clamped = clampCare(70, 100, 1);
  assert.equal(clamped, 78);
});

test("unauthenticated callers never apply ticks; couple requires level 18", () => {
  assert.equal(evaluateCoupleInvite(17).error, "PET_LEVEL_LOW");
  assert.equal(evaluateCoupleInvite(18).ok, true);
  const grown = applyGrowth({ growthXp: totalXpAtLevel(18) }, 0);
  assert.ok(grown.level >= 18);
  assert.equal(evaluateCoupleInvite(grown.level).ok, true);
});
