"use strict";

const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");
const config = require("./config");

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.user,
      password: config.mysql.password,
      database: config.mysql.database,
      waitForConnections: true,
      connectionLimit: 8,
      charset: "utf8mb4",
      timezone: "Z"
    });
  }
  return pool;
}

async function query(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

async function withTransaction(work) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

async function applySchema() {
  const sqlPath = path.join(__dirname, "../docs/init.sql");
  const raw = fs.readFileSync(sqlPath, "utf8");
  const statements = raw
    .split(/;\s*(?:\r?\n|$)/)
    .map((part) => part.replace(/^\s*--.*$/gm, "").trim())
    .filter((part) => part && !/^CREATE\s+DATABASE/i.test(part) && !/^USE\s+/i.test(part));
  const admin = await mysql.createConnection({
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    charset: "utf8mb4"
  });
  try {
    for (const statement of statements) {
      await admin.query(statement);
    }
    await ensureGrowthColumns(admin);
    await ensureCloudColumns(admin);
  } finally {
    await admin.end();
  }
}

async function ensureGrowthColumns(conn) {
  const [cols] = await conn.query("SHOW COLUMNS FROM pets");
  const names = new Set(cols.map((col) => col.Field));
  const add = [];
  if (!names.has("growth_xp")) add.push("ADD COLUMN growth_xp INT UNSIGNED NOT NULL DEFAULT 0");
  if (!names.has("growth_level")) add.push("ADD COLUMN growth_level TINYINT UNSIGNED NOT NULL DEFAULT 1");
  if (!names.has("feed_count")) add.push("ADD COLUMN feed_count INT UNSIGNED NOT NULL DEFAULT 0");
  if (!names.has("growth_xp_day")) add.push("ADD COLUMN growth_xp_day INT UNSIGNED NOT NULL DEFAULT 0");
  if (!names.has("growth_xp_day_at")) add.push("ADD COLUMN growth_xp_day_at DATE NULL");
  if (add.length) await conn.query(`ALTER TABLE pets ${add.join(", ")}`);
}

async function ensureCloudColumns(conn) {
  const [cols] = await conn.query("SHOW COLUMNS FROM pets");
  const names = new Set(cols.map((col) => col.Field));
  if (!names.has("account_id")) {
    await conn.query("ALTER TABLE pets ADD COLUMN account_id VARCHAR(64) NULL");
    try {
      await conn.query("ALTER TABLE pets ADD UNIQUE KEY uk_pets_account (account_id)");
    } catch {
      // already present
    }
  }
  try {
    await conn.query(
      "ALTER TABLE shop_sku MODIFY kind ENUM('food','med','furn','toy','equipment','clothing','game') NOT NULL"
    );
  } catch {
    // catalog already widened or table missing
  }
}

async function ping() {
  const rows = await query("SELECT 1 AS ok");
  return rows[0]?.ok === 1;
}

module.exports = { getPool, query, withTransaction, applySchema, ping };
