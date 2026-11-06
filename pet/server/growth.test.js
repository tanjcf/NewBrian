"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DAILY_XP_CAP,
  MAX_LEVEL,
  MAX_XP,
  FORMS,
  xpToNext,
  totalXpAtLevel,
  levelFromXp,
  formFromLevel,
  growthXpFor,
  applyGrowth,
  backfillXp,
  growthView
} = require("./growth");

test("kit cub youth adult map onto levels 1-30", () => {
  assert.equal(FORMS.length, 4);
  assert.equal(formFromLevel(1).id, "kit");
  assert.equal(formFromLevel(5).name, "奶猫");
  assert.equal(formFromLevel(6).id, "cub");
  assert.equal(formFromLevel(12).chapter, "团子长肉");
  assert.equal(formFromLevel(13).id, "youth");
  assert.equal(formFromLevel(21).id, "adult");
  assert.equal(formFromLevel(30).name, "成猫");
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(totalXpAtLevel(6)), 6);
  assert.equal(levelFromXp(totalXpAtLevel(21)), 21);
  assert.equal(levelFromXp(MAX_XP), MAX_LEVEL);
  assert.equal(xpToNext(30), 0);
});

test("staple food yields more XP than the wrong meal in that chapter", () => {
  assert.ok(growthXpFor("kit", "milk") > growthXpFor("kit", "fish"));
  assert.ok(growthXpFor("kit", "milk") > growthXpFor("kit", "can"));
  assert.ok(growthXpFor("cub", "fish") > growthXpFor("cub", "milk"));
  assert.ok(growthXpFor("cub", "fish") > growthXpFor("cub", "can"));
  assert.ok(growthXpFor("adult", "can") > growthXpFor("adult", "milk"));
  assert.ok(growthXpFor("adult", "can") > growthXpFor("adult", "feed"));
  assert.equal(growthXpFor("kit", "milk", 96) < growthXpFor("kit", "milk", 40), true);
});

test("daily cap and form evolution from one-bite-at-a-time feeding", () => {
  const first = applyGrowth({ growthXp: 0, growthXpDay: 0 }, 14, new Date("2026-11-01T12:00:00.000Z"));
  assert.equal(first.applied, 14);
  assert.equal(first.level, 2);
  assert.equal(first.form.id, "kit");
  assert.equal(first.leveled, true);
  const overflow = applyGrowth({
    growthXp: first.growthXp,
    growthXpDay: first.growthXpDay,
    growthXpDayAt: first.growthXpDayAt
  }, 40, new Date("2026-11-01T18:00:00.000Z"));
  assert.equal(overflow.growthXpDay, DAILY_XP_CAP);
  assert.equal(overflow.capped, true);
  assert.ok(overflow.growthXp < totalXpAtLevel(6));
  const nextDay = applyGrowth({
    growthXp: overflow.growthXp,
    growthXpDay: overflow.growthXpDay,
    growthXpDayAt: overflow.growthXpDayAt
  }, 40, new Date("2026-11-02T12:00:00.000Z"));
  assert.equal(nextDay.growthXpDay, 40);
  const toCub = applyGrowth({ growthXp: totalXpAtLevel(6) - 1 }, 12);
  assert.equal(toCub.evolved, true);
  assert.equal(toCub.form.id, "cub");
  assert.equal(toCub.level, 6);
});

test("existing companions backfill toward adult instead of shrinking to a kit", () => {
  assert.equal(backfillXp(1), 0);
  assert.ok(backfillXp(4) >= totalXpAtLevel(6));
  assert.equal(formFromLevel(levelFromXp(backfillXp(20))).id, "adult");
  const view = growthView({ growthXp: 0, feedCount: 0 });
  assert.equal(view.form.id, "kit");
  assert.equal(view.level.n, 1);
  assert.equal(view.form.stapleName, "鲜奶");
});
