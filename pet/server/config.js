"use strict";

function number(name, fallback) {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

module.exports = {
  port: number("PET_PORT", 3780),
  mysql: {
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: number("MYSQL_PORT", 3307),
    user: process.env.MYSQL_USER || "xinxin",
    password: process.env.MYSQL_PASSWORD || "xinxin_dev",
    database: process.env.MYSQL_DATABASE || "xinxin_pet"
  }
};
