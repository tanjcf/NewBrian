"use strict";

const http = require("node:http");
const store = require("./store");

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => {
      chunks.push(chunk);
      if (chunks.reduce((sum, part) => sum + part.length, 0) > 64 * 1024) {
        reject(new Error("body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("invalid json"));
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(json)
  });
  res.end(json);
}

function statusOf(error) {
  if (error.code === "PET_NOT_FOUND") return 404;
  if (error.code === "PET_NO_COINS" || error.code === "PET_EMPTY_BAG" || error.code === "PET_NO_SKU" || error.code === "PET_BAD_ACT" || error.code === "PET_BAD_ITEM") {
    return 400;
  }
  return 500;
}

function accountOf(req, url, body) {
  return String(body?.accountId || url.searchParams.get("accountId") || req.headers["x-pet-account-id"] || "").trim();
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    try {
      if (req.method === "GET" && url.pathname === "/health") {
        await store.ping();
        send(res, 200, { ok: true, database: "mysql" });
        return;
      }
      if (req.method === "GET" && url.pathname === "/pet") {
        send(res, 200, { pet: await store.load(accountOf(req, url, {})) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/pet/hatch") {
        const body = await readBody(req);
        send(res, 200, { pet: await store.hatch({ ...body, accountId: accountOf(req, url, body) }) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/pet/act") {
        const body = await readBody(req);
        send(res, 200, await store.act(String(body.kind || ""), accountOf(req, url, body)));
        return;
      }
      if (req.method === "POST" && url.pathname === "/pet/talk") {
        const body = await readBody(req);
        send(res, 200, { pet: await store.talk(String(body.text || ""), accountOf(req, url, body)) });
        return;
      }
      if (req.method === "GET" && url.pathname === "/shop") {
        send(res, 200, { shop: await store.listShop() });
        return;
      }
      if (req.method === "POST" && url.pathname === "/shop/buy") {
        const body = await readBody(req);
        send(res, 200, { pet: await store.buy(String(body.id || ""), accountOf(req, url, body)) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/bag/use") {
        const body = await readBody(req);
        send(res, 200, await store.useItem(String(body.id || ""), accountOf(req, url, body)));
        return;
      }
      if (req.method === "GET" && url.pathname === "/weather") {
        send(res, 200, { weather: await store.weather() });
        return;
      }
      if (req.method === "POST" && url.pathname === "/pet/position") {
        const body = await readBody(req);
        send(res, 200, { pet: await store.updatePosition(body, accountOf(req, url, body)) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/pet/mirror") {
        const body = await readBody(req);
        send(res, 200, { pet: await store.mirrorCloud(accountOf(req, url, body), body) });
        return;
      }
      send(res, 404, { error: "NOT_FOUND" });
    } catch (error) {
      send(res, statusOf(error), { error: error.code || "PET_ERROR", message: error.message });
    }
  });
}

module.exports = { createServer };
