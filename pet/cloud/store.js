"use strict";

const db = require("../server/db");
const { growthView, formFromLevel, levelFromXp } = require("../server/growth");
const { applyHeartbeat, evaluateCoupleInvite, clampCare } = require("./heartbeat");
const { petError } = require("./auth");

function iso(value) {
  if (!value) return new Date().toISOString();
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function featuresOf(level) {
  const n = Math.max(1, Number(level) || 1);
  return {
    couple: n >= 18,
    jobs: n >= 21,
    lobby: true,
    games: n >= 8,
    trade: n >= 8
  };
}

function snapshotPet(row, extras = {}) {
  const view = growthView({
    growthXp: extras.growthXp ?? row.growth_xp,
    growthLevel: extras.growthLevel ?? row.growth_level,
    growthXpDay: extras.dailyXp ?? row.daily_xp,
    feedCount: row.feed_count
  });
  return {
    id: Number(row.id),
    accountId: row.account_id || extras.accountId || "",
    xinhao: extras.xinhao || row.xinhao || "",
    name: row.name,
    gender: row.gender,
    hunger: Number(row.hunger),
    hygiene: Number(row.hygiene),
    mood: Number(row.mood),
    energy: Number(row.energy),
    health: Number(row.health),
    bond: Number(row.bond),
    coins: Number(extras.coins ?? row.coins),
    bag: extras.bag || [],
    furniture: extras.furniture || { tree: false, stool: false, beach: false },
    bornAt: iso(row.born_at),
    lastCareAt: iso(row.last_care_at),
    occupancy: extras.occupancy || "idle",
    occupancyUntil: extras.occupancyUntil || null,
    ailments: extras.ailments || [],
    growthXp: view.growthXp,
    growthLevel: view.growthLevel,
    form: view.form,
    level: view.level,
    loadout: extras.loadout || { scarf: null, collar: null, charm: null, paws: null, skin: "default" },
    partner: extras.partner || null,
    jobs: { unlocked: view.growthLevel >= 21, active: extras.jobActive || null }
  };
}

async function loadAccount(accountId) {
  const rows = await db.query(
    `SELECT a.account_id, a.pet_id, a.xinhao, c.growth_xp, c.growth_level, c.coins, c.occupancy,
            c.occupancy_until, c.last_heartbeat_at, c.daily_xp, c.daily_xp_at, c.care_flags, c.dead_at,
            p.*
     FROM pet_accounts a
     JOIN pets p ON p.id = a.pet_id
     LEFT JOIN pet_cloud c ON c.pet_id = a.pet_id
     WHERE a.account_id = ?
     LIMIT 1`,
    [accountId]
  );
  return rows[0] || null;
}

async function bagOf(petId) {
  const rows = await db.query(
    "SELECT item_id AS id, item_count AS count FROM pet_bag WHERE pet_id = ? AND item_count > 0",
    [petId]
  );
  return rows.map((row) => ({ id: row.id, count: Number(row.count) }));
}

async function furnitureOf(petId) {
  const rows = await db.query("SELECT furniture_key AS k, owned FROM pet_furniture WHERE pet_id = ?", [petId]);
  const furniture = { tree: false, stool: false, beach: false };
  for (const row of rows) furniture[row.k] = Boolean(row.owned);
  return furniture;
}

async function achievementsOf(petId) {
  const rows = await db.query(
    "SELECT achievement_id AS id, unlocked_at AS unlockedAt FROM pet_achievements WHERE pet_id = ?",
    [petId]
  );
  return rows.map((row) => ({ id: row.id, unlockedAt: iso(row.unlockedAt) }));
}

async function unlockAchievement(petId, id) {
  await db.query(
    "INSERT IGNORE INTO pet_achievements (pet_id, achievement_id, unlocked_at) VALUES (?, ?, ?)",
    [petId, id, new Date()]
  );
}

async function snapshot(accountId) {
  const row = await loadAccount(accountId);
  if (!row) {
    return {
      ok: true,
      serverTime: new Date().toISOString(),
      online: true,
      pet: null,
      partnerInvite: null,
      achievements: [],
      features: featuresOf(1)
    };
  }
  const flags = typeof row.care_flags === "string" ? JSON.parse(row.care_flags || "{}") : (row.care_flags || {});
  const last = row.last_heartbeat_at ? new Date(row.last_heartbeat_at).getTime() : 0;
  const heartbeatLive = last > 0 && Date.now() - last <= 90 * 1000;
  const pet = snapshotPet(row, {
    accountId,
    xinhao: row.xinhao,
    growthXp: row.growth_xp,
    growthLevel: row.growth_level,
    coins: row.coins,
    occupancy: row.occupancy || "idle",
    occupancyUntil: row.occupancy_until ? iso(row.occupancy_until) : null,
    ailments: flags.ailments || [],
    bag: await bagOf(row.pet_id),
    furniture: await furnitureOf(row.pet_id)
  });
  pet.online = heartbeatLive;
  pet.xpSource = "heartbeat";
  return {
    ok: true,
    serverTime: new Date().toISOString(),
    online: heartbeatLive,
    pet,
    partnerInvite: null,
    achievements: await achievementsOf(row.pet_id),
    features: featuresOf(pet.growthLevel)
  };
}

async function nextXinhao(conn) {
  await conn.query("UPDATE pet_xinhao_seq SET next_n = LAST_INSERT_ID(next_n) + 1");
  const [rows] = await conn.query("SELECT LAST_INSERT_ID() AS n");
  return String(rows[0].n);
}

async function hatch(accountId, { gender, name }) {
  const existing = await loadAccount(accountId);
  if (existing) throw petError("PET_ALREADY_BOUND", "这个账号已经有芯芯了");
  const petGender = gender === "girl" ? "girl" : "boy";
  const petName = String(name || "芯芯").replace(/\s+/g, "").slice(0, 8) || "芯芯";
  const now = new Date();
  const petId = await db.withTransaction(async (conn) => {
    const xinhao = await nextXinhao(conn);
    const [result] = await conn.query(
      `INSERT INTO pets
        (account_id, name, gender, hunger, hygiene, mood, energy, health, bond, coins, born_at, last_care_at, last_login_at,
         growth_xp, growth_level, feed_count, growth_xp_day, growth_xp_day_at)
       VALUES (?, ?, ?, 78, 86, 74, 82, 88, 12, 24, ?, ?, ?, 0, 1, 0, 0, NULL)`,
      [accountId, petName, petGender, now, now, now]
    );
    const id = result.insertId;
    await conn.query(
      "INSERT INTO pet_accounts (account_id, pet_id, xinhao, created_at) VALUES (?, ?, ?, ?)",
      [accountId, id, xinhao, now]
    );
    await conn.query(
      `INSERT INTO pet_cloud (pet_id, growth_xp, growth_level, coins, occupancy, last_heartbeat_at, daily_xp, daily_xp_at, care_flags)
       VALUES (?, 0, 1, 24, 'idle', NULL, 0, NULL, JSON_OBJECT())`,
      [id]
    );
    await conn.query(
      "INSERT INTO pet_ledger (pet_id, delta, reason, ref, balance_after, created_at) VALUES (?, 24, 'hatch_grant', ?, 24, ?)",
      [id, xinhao, now]
    );
    await conn.query("INSERT INTO pet_bag (pet_id, item_id, item_count) VALUES (?, 'yarn', 1)", [id]);
    for (const key of ["tree", "stool", "beach"]) {
      await conn.query("INSERT INTO pet_furniture (pet_id, furniture_key, owned) VALUES (?, ?, 0)", [id, key]);
    }
    return id;
  });
  void petId;
  return snapshot(accountId);
}

async function heartbeat(accountId, body) {
  const row = await loadAccount(accountId);
  if (!row) throw petError("PET_NOT_FOUND", "还没有芯芯", 404);
  const now = new Date();
  const nonce = String(body?.client_nonce || body?.nonce || "").slice(0, 64);
  if (nonce) {
    try {
      await db.query("INSERT INTO pet_heartbeat_nonce (pet_id, nonce, created_at) VALUES (?, ?, ?)", [row.pet_id, nonce, now]);
    } catch {
      const snap = await snapshot(accountId);
      return { ...snap, heartbeat: { accepted: false, reason: "duplicate", applied: 0 } };
    }
    await db.query("DELETE FROM pet_heartbeat_nonce WHERE created_at < DATE_SUB(?, INTERVAL 10 MINUTE)", [now]);
  }
  const hunger = clampCare(Number(row.hunger), body?.care?.hunger);
  const result = applyHeartbeat({
    now,
    lastHeartbeatAt: row.last_heartbeat_at,
    occupancy: body?.occupancy || row.occupancy || "idle",
    hunger,
    health: Number(row.health),
    growthXp: Number(row.growth_xp || 0),
    dailyXp: Number(row.daily_xp || 0),
    dailyXpAt: row.daily_xp_at,
    clientXp: body?.xp,
    stapleOk: Boolean(body?.stapleOk)
  });
  await db.query(
    `UPDATE pet_cloud SET growth_xp = ?, growth_level = ?, last_heartbeat_at = ?, daily_xp = ?, daily_xp_at = ?, occupancy = ?
     WHERE pet_id = ?`,
    [result.growthXp, result.growthLevel, now, result.dailyXp, result.dailyXpAt || null, result.occupancy, row.pet_id]
  );
  await db.query("UPDATE pets SET hunger = ?, growth_xp = ?, growth_level = ? WHERE id = ?", [
    hunger, result.growthXp, result.growthLevel, row.pet_id
  ]);
  await db.query(
    "INSERT INTO pet_heartbeat_log (pet_id, at_time, accepted, reason) VALUES (?, ?, ?, ?)",
    [row.pet_id, now, result.accepted ? 1 : 0, result.reason]
  );
  if (result.accepted) await unlockAchievement(row.pet_id, "first_heartbeat");
  const snap = await snapshot(accountId);
  return { ...snap, heartbeat: { accepted: result.accepted, reason: result.reason, applied: result.applied } };
}

async function coupleInvite(accountId, body) {
  const row = await loadAccount(accountId);
  if (!row) throw petError("PET_NOT_FOUND", "还没有芯芯", 404);
  const check = evaluateCoupleInvite(levelFromXp(row.growth_xp));
  if (!check.ok) throw petError(check.error, check.message);
  const occupancy = row.occupancy || "idle";
  if (occupancy !== "idle" && occupancy !== "sleeping") throw petError("PET_OCCUPIED", "现在走不开");
  void body;
  return { ok: true, invite: null, message: "等待对方用芯号回应" };
}

async function listShop() {
  try {
    const rows = await db.query("SELECT * FROM shop_sku ORDER BY kind, price");
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      price: Number(row.price),
      kind: row.kind,
      hunger: Number(row.hunger),
      mood: Number(row.mood),
      energy: Number(row.energy),
      health: Number(row.health),
      furnitureKey: row.furniture_key
    }));
  } catch {
    return [];
  }
}

async function visitPresence(accountId) {
  const row = await loadAccount(accountId);
  if (!row) return { online: false, partner: null };
  const last = row.last_heartbeat_at ? new Date(row.last_heartbeat_at).getTime() : 0;
  const online = last > 0 && Date.now() - last <= 90 * 1000;
  return { online, partner: null, occupancy: row.occupancy || "idle" };
}

module.exports = {
  snapshot,
  hatch,
  heartbeat,
  coupleInvite,
  listShop,
  visitPresence,
  featuresOf,
  formFromLevel
};
