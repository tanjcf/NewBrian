"use strict";

const http = require("node:http");
const https = require("node:https");
const db = require("./db");
const {
  formFromXp,
  growthView,
  levelFromXp
} = require("./growth");

function getJson(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, { timeout: 4500 }, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
        if (data.length > 200000) res.destroy();
      });
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
  });
}

function seasonOf(date) {
  const month = date.getMonth() + 1;
  if (month === 12 || month <= 2) return "winter";
  if (month <= 5) return "spring";
  if (month <= 8) return "summer";
  return "autumn";
}

const SEASON_LABEL = { spring: "春天", summer: "夏天", autumn: "秋天", winter: "冬天" };

function weatherLabel(code) {
  if (code <= 1) return "晴";
  if (code <= 3) return "多云";
  if (code <= 48) return "雾";
  if (code <= 67) return "雨";
  if (code <= 77) return "雪";
  return "阴";
}

function clamp(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function iso(value) {
  if (!value) return new Date().toISOString();
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function stageOf(state) {
  const days = companionDays(state);
  const bond = Number(state.bond) || 0;
  if (bond >= 76 && days >= 14) return { id: "family", name: "家人" };
  if (bond >= 46) return { id: "close", name: "熟了" };
  return { id: "new", name: "刚回家" };
}

function companionDays(state) {
  const born = Date.parse(state.bornAt || 0);
  if (!Number.isFinite(born)) return 1;
  return Math.max(1, Math.floor((Date.now() - born) / 86400000) + 1);
}

function feelingOf(state) {
  const girl = state.gender === "girl";
  const form = formFromXp(state.growthXp);
  if (state.hunger < 28) {
    if (form.id === "kit") return girl ? "想喝一口奶，就一小口。" : "肚肚空了。鲜奶，慢慢喂。";
    if (form.id === "cub") return girl ? "想咬一根小鱼干。" : "想吃小鱼干。就一根。";
    if (form.id === "youth") return girl ? "想吃小鱼干，也可以一点点罐头。" : "小鱼干打底。罐头也行。";
    return girl ? "想吃一口鱼，就一小口。" : "肚肚空了，想挨着你吃一口。";
  }
  if (state.energy < 25) return girl ? "眼皮在打架，想被哄睡。" : "有点乏。你在旁边我就敢睡。";
  if (state.hygiene < 28) return girl ? "毛毛乱了，想被轻轻梳。" : "毛毛翘了。你顺一顺就好。";
  if (state.mood < 30) return girl ? "你再陪我一会儿好不好。" : "……你还在吗。我等你。";
  if (state.bond >= 76) return girl ? "就这样挨着你，刚刚好。" : "这样就好。我哪儿也不去。";
  if (state.bond >= 46) return girl ? "看到你，尾巴自己摇起来了。" : "你回来了。我把座位留给你。";
  return girl ? "我在呢。慢慢养我就好。" : "我在。不急，我们慢慢熟。";
}

function withView(state) {
  if (!state) return null;
  return {
    ...state,
    days: companionDays(state),
    stage: stageOf(state),
    feeling: feelingOf(state),
    ...growthView(state)
  };
}

function grewPayload() {
  return undefined;
}

function rowToPet(row, bag, furniture) {
  return {
    id: Number(row.id),
    name: row.name,
    gender: row.gender,
    hunger: Number(row.hunger),
    hygiene: Number(row.hygiene),
    mood: Number(row.mood),
    energy: Number(row.energy),
    health: Number(row.health),
    bond: Number(row.bond),
    coins: Number(row.coins),
    bag,
    furniture,
    bornAt: iso(row.born_at),
    lastCareAt: iso(row.last_care_at),
    lastLoginAt: iso(row.last_login_at),
    homeX: Number(row.home_x) || 0,
    x: Number(row.pos_x) || 0,
    y: Number(row.pos_y) || 0,
    growthXp: Number(row.growth_xp) || 0,
    growthLevel: Number(row.growth_level) || 1,
    feedCount: Number(row.feed_count) || 0,
    growthXpDay: Number(row.growth_xp_day) || 0,
    growthXpDayAt: row.growth_xp_day_at ? iso(row.growth_xp_day_at).slice(0, 10) : "",
    accountId: row.account_id || "",
    occupancy: "idle",
    online: false,
    xpSource: "heartbeat"
  };
}

async function loadBag(petId) {
  const rows = await db.query(
    "SELECT item_id AS id, item_count AS count FROM pet_bag WHERE pet_id = ? AND item_count > 0",
    [petId]
  );
  return rows.map((row) => ({ id: row.id, count: Number(row.count) }));
}

async function loadFurniture(petId) {
  const rows = await db.query(
    "SELECT furniture_key AS k, owned FROM pet_furniture WHERE pet_id = ?",
    [petId]
  );
  const furniture = { tree: false, stool: false, beach: false };
  for (const row of rows) furniture[row.k] = Boolean(row.owned);
  return furniture;
}

async function loadActive(accountId) {
  const id = String(accountId || "").trim();
  const rows = id
    ? await db.query("SELECT * FROM pets WHERE account_id = ? LIMIT 1", [id])
    : await db.query("SELECT * FROM pets WHERE account_id IS NULL ORDER BY id DESC LIMIT 1");
  if (!rows.length) return null;
  const pet = rows[0];
  return rowToPet(pet, await loadBag(pet.id), await loadFurniture(pet.id));
}

function decay(state) {
  const missed = Date.now() - Date.parse(state.lastCareAt || state.bornAt || 0);
  const steps = Math.min(24, Math.floor(Math.max(0, missed) / (16 * 1000)));
  if (steps <= 0) return state;
  const next = { ...state };
  next.hunger = clamp(next.hunger - steps);
  next.hygiene = clamp(next.hygiene - steps);
  next.mood = clamp(next.mood - (missed > 20 * 60 * 1000 ? steps * 2 : steps));
  next.energy = clamp(next.energy - steps);
  if (next.hunger < 28 || next.hygiene < 28) next.health = clamp(next.health - steps);
  return next;
}

async function savePet(state) {
  await db.query(
    `UPDATE pets SET
      name = ?, gender = ?, hunger = ?, hygiene = ?, mood = ?, energy = ?, health = ?,
      bond = ?, coins = ?, last_care_at = ?, last_login_at = ?, home_x = ?, pos_x = ?, pos_y = ?,
      growth_xp = ?, growth_level = ?, feed_count = ?, growth_xp_day = ?, growth_xp_day_at = ?
     WHERE id = ?`,
    [
      state.name, state.gender, clamp(state.hunger), clamp(state.hygiene), clamp(state.mood),
      clamp(state.energy), clamp(state.health), clamp(state.bond), Math.max(0, Math.round(state.coins || 0)),
      new Date(state.lastCareAt), new Date(state.lastLoginAt || Date.now()),
      Math.round(state.homeX || 0), Math.round(state.x || 0), Math.round(state.y || 0),
      Math.max(0, Math.round(state.growthXp || 0)),
      Math.max(1, Math.round(state.growthLevel || levelFromXp(state.growthXp))),
      Math.max(0, Math.round(state.feedCount || 0)),
      Math.max(0, Math.round(state.growthXpDay || 0)),
      state.growthXpDayAt || null,
      state.id
    ]
  );
  return loadById(state.id);
}

async function loadById(id) {
  const rows = await db.query("SELECT * FROM pets WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) return null;
  return rowToPet(rows[0], await loadBag(id), await loadFurniture(id));
}

async function load(accountId) {
  const current = await loadActive(accountId);
  if (!current) return null;
  const next = decay(current);
  next.lastLoginAt = new Date().toISOString();
  if (
    next.hunger !== current.hunger ||
    next.hygiene !== current.hygiene ||
    next.mood !== current.mood ||
    next.energy !== current.energy ||
    next.health !== current.health
  ) {
    await savePet(next);
  } else {
    await db.query("UPDATE pets SET last_login_at = ? WHERE id = ?", [new Date(), current.id]);
  }
  return withView(await loadById(current.id));
}

async function hatch({ gender, name, accountId }) {
  const now = new Date();
  const petGender = gender === "girl" ? "girl" : "boy";
  const petName = String(name || "芯芯").replace(/\s+/g, "").slice(0, 8) || "芯芯";
  const account = String(accountId || "").trim() || null;
  if (account) {
    const existing = await loadActive(account);
    if (existing) return withView(existing);
  }
  return db.withTransaction(async (conn) => {
    const [result] = await conn.query(
      `INSERT INTO pets
        (account_id, name, gender, hunger, hygiene, mood, energy, health, bond, coins, born_at, last_care_at, last_login_at,
         growth_xp, growth_level, feed_count, growth_xp_day, growth_xp_day_at)
       VALUES (?, ?, ?, 78, 86, 74, 82, 88, 12, 24, ?, ?, ?, 0, 1, 0, 0, NULL)`,
      [account, petName, petGender, now, now, now]
    );
    const id = result.insertId;
    await conn.query(
      "INSERT INTO pet_bag (pet_id, item_id, item_count) VALUES (?, 'yarn', 1)",
      [id]
    );
    for (const key of ["tree", "stool", "beach"]) {
      await conn.query(
        "INSERT INTO pet_furniture (pet_id, furniture_key, owned) VALUES (?, ?, 0)",
        [id, key]
      );
    }
    return id;
  }).then((id) => loadById(id)).then(withView);
}

async function listShop() {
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
}

async function bump(state, amount) {
  state.bond = clamp(state.bond + amount);
  state.lastCareAt = new Date().toISOString();
}

async function act(kind, accountId) {
  const state = await loadActive(accountId);
  if (!state) {
    const error = new Error("还没有芯芯");
    error.code = "PET_NOT_FOUND";
    throw error;
  }
  if (kind === "feed") {
    state.feedCount = Math.max(0, Math.round(state.feedCount || 0)) + 1;
    state.hunger = clamp(state.hunger + 36);
    state.mood = clamp(state.mood + 8);
    state.energy = clamp(state.energy + 4);
    await bump(state, 2);
    state._pose = "eat";
  } else if (kind === "wash") {
    state.hygiene = clamp(state.hygiene + 38);
    state.mood = clamp(state.mood + 6);
    await bump(state, 2);
    state._pose = "bath";
  } else if (kind === "sleep") {
    state.energy = clamp(state.energy + 42);
    state.mood = clamp(state.mood + 6);
    state.hunger = clamp(state.hunger - 3);
    await bump(state, 2);
    state._pose = "sleep";
  } else if (kind === "play") {
    if (state.energy < 18) {
      state.energy = clamp(state.energy + 28);
      state.mood = clamp(state.mood + 4);
      await bump(state, 1);
      state._pose = "sleep";
    } else {
      state.mood = clamp(state.mood + 18);
      state.energy = clamp(state.energy - 10);
      state.hunger = clamp(state.hunger - 6);
      await bump(state, 3);
      state._pose = "play";
    }
  } else if (kind === "poke") {
    state.mood = clamp(state.mood + 4);
    state.energy = clamp(state.energy - 1);
    await bump(state, 1);
    state._pose = "wave";
  } else if (kind === "tickle") {
    state.mood = clamp(state.mood + 6);
    state.energy = clamp(state.energy - 2);
    await bump(state, 2);
    state._pose = "roll";
  } else if (kind === "wag") {
    state.mood = clamp(state.mood + 2);
    await bump(state, 1);
    state._pose = "wag";
  } else {
    const error = new Error("未知动作");
    error.code = "PET_BAD_ACT";
    throw error;
  }
  const pose = state._pose;
  delete state._pose;
  const saved = await savePet(state);
  return { ...withView(saved), pose, grew: grewPayload() };
}

async function talk(text, accountId) {
  const state = await loadActive(accountId);
  if (!state) {
    const error = new Error("还没有芯芯");
    error.code = "PET_NOT_FOUND";
    throw error;
  }
  state.mood = clamp(state.mood + 3);
  await bump(state, 1);
  const saved = await savePet(state);
  return { ...withView(saved), grew: grewPayload() };
}

async function buy(itemId, accountId) {
  const state = await loadActive(accountId);
  if (!state) {
    const error = new Error("还没有芯芯");
    error.code = "PET_NOT_FOUND";
    throw error;
  }
  const skus = await listShop();
  const item = skus.find((row) => row.id === itemId);
  if (!item) {
    const error = new Error("没有这个商品");
    error.code = "PET_NO_SKU";
    throw error;
  }
  if (state.coins < item.price) {
    const error = new Error("硬币不够");
    error.code = "PET_NO_COINS";
    throw error;
  }
  await db.withTransaction(async (conn) => {
    await conn.query("UPDATE pets SET coins = coins - ?, last_care_at = ? WHERE id = ? AND coins >= ?", [
      item.price, new Date(), state.id, item.price
    ]);
    if (item.kind === "furn" && item.furnitureKey) {
      await conn.query(
        `INSERT INTO pet_furniture (pet_id, furniture_key, owned) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE owned = 1`,
        [state.id, item.furnitureKey]
      );
    } else {
      await conn.query(
        `INSERT INTO pet_bag (pet_id, item_id, item_count) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE item_count = item_count + 1`,
        [state.id, item.id]
      );
    }
  });
  return withView(await loadById(state.id));
}

async function useItem(itemId, accountId) {
  const state = await loadActive(accountId);
  if (!state) {
    const error = new Error("还没有芯芯");
    error.code = "PET_NOT_FOUND";
    throw error;
  }
  const skus = await listShop();
  const item = skus.find((row) => row.id === itemId);
  if (!item || item.kind === "furn") {
    const error = new Error("不能这样用");
    error.code = "PET_BAD_ITEM";
    throw error;
  }
  const bagRow = state.bag.find((row) => row.id === itemId);
  if (!bagRow || bagRow.count < 1) {
    const error = new Error("包里没有");
    error.code = "PET_EMPTY_BAG";
    throw error;
  }
  await db.withTransaction(async (conn) => {
    const [changed] = await conn.query(
      "UPDATE pet_bag SET item_count = item_count - 1 WHERE pet_id = ? AND item_id = ? AND item_count > 0",
      [state.id, itemId]
    );
    if (!changed.affectedRows) throw Object.assign(new Error("包里没有"), { code: "PET_EMPTY_BAG" });
    if (item.kind === "food") {
      state.feedCount = Math.max(0, Math.round(state.feedCount || 0)) + 1;
    }
    state.hunger = clamp(state.hunger + item.hunger);
    state.mood = clamp(state.mood + item.mood);
    state.energy = clamp(state.energy + item.energy);
    state.health = clamp(state.health + item.health);
    state.lastCareAt = new Date().toISOString();
    await conn.query(
      `UPDATE pets SET hunger = ?, mood = ?, energy = ?, health = ?, last_care_at = ?,
        growth_xp = ?, growth_level = ?, feed_count = ?, growth_xp_day = ?, growth_xp_day_at = ?
       WHERE id = ?`,
      [
        state.hunger, state.mood, state.energy, state.health, new Date(),
        state.growthXp, state.growthLevel, state.feedCount, state.growthXpDay, state.growthXpDayAt || null,
        state.id
      ]
    );
  });
  const saved = withView(await loadById(state.id));
  return { ...saved, pose: item.kind === "med" ? "happy" : "eat", grew: grewPayload() };
}

async function weather() {
  const season = seasonOf(new Date());
  let lat = Number(process.env.PET_LAT);
  let lon = Number(process.env.PET_LON);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    try {
      const geo = await getJson("http://ip-api.com/json/?fields=status,lat,lon");
      if (geo.status === "success") {
        lat = Number(geo.lat);
        lon = Number(geo.lon);
      }
    } catch {
      lat = 31.23;
      lon = 121.47;
    }
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    lat = 31.23;
    lon = 121.47;
  }
  try {
    const data = await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,temperature_2m,cloud_cover`
    );
    const current = data.current || {};
    const code = Number(current.weather_code ?? 0);
    const sunny = code <= 1;
    const beachOk = sunny && (season === "spring" || season === "summer");
    return {
      season,
      sunny,
      beachOk,
      code,
      temperature: Number(current.temperature_2m),
      label: `${SEASON_LABEL[season]} · ${weatherLabel(code)}`
    };
  } catch {
    return {
      season,
      sunny: false,
      beachOk: false,
      code: -1,
      label: `${SEASON_LABEL[season]} · 天气未读到`
    };
  }
}

async function updatePosition({ x, y, homeX }, accountId) {
  const state = await loadActive(accountId);
  if (!state) return null;
  state.x = Math.round(Number(x) || 0);
  state.y = Math.round(Number(y) || 0);
  if (Number.isFinite(Number(homeX))) state.homeX = Math.round(Number(homeX));
  return withView(await savePet(state));
}

async function mirrorCloud(accountId, patch) {
  const state = await loadActive(accountId);
  if (!state) return null;
  if (Number.isFinite(Number(patch.growthXp))) state.growthXp = Math.max(0, Math.round(Number(patch.growthXp)));
  if (Number.isFinite(Number(patch.growthLevel))) state.growthLevel = Math.max(1, Math.round(Number(patch.growthLevel)));
  if (Number.isFinite(Number(patch.coins))) state.coins = Math.max(0, Math.round(Number(patch.coins)));
  if (Number.isFinite(Number(patch.growthXpDay))) state.growthXpDay = Math.max(0, Math.round(Number(patch.growthXpDay)));
  if (patch.growthXpDayAt) state.growthXpDayAt = String(patch.growthXpDayAt).slice(0, 10);
  return withView(await savePet(state));
}

module.exports = {
  load,
  hatch,
  act,
  talk,
  buy,
  useItem,
  listShop,
  weather,
  updatePosition,
  mirrorCloud,
  ping: db.ping,
  applySchema: db.applySchema
};
