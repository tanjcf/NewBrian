"use strict";

const http = require("node:http");
const store = require("./store");
const { introspect, petError } = require("./auth");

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

function normalizePath(pathname) {
  return pathname.replace(/^\/api\/desktop\/pet(?=\/|$)/, "") || "/";
}

function createServer(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const authOrigin = options.authOrigin || process.env.AUTH_ORIGIN || "";
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const path = normalizePath(url.pathname);
    try {
      if (req.method === "GET" && path === "/health") {
        send(res, 200, { ok: true, cloud: true });
        return;
      }
      const user = await introspect(req, fetchImpl, authOrigin);
      if (req.method === "GET" && path === "/snapshot") {
        send(res, 200, await store.snapshot(user.id));
        return;
      }
      if (req.method === "POST" && path === "/hatch") {
        send(res, 200, await store.hatch(user.id, await readBody(req)));
        return;
      }
      if (req.method === "POST" && path === "/heartbeat") {
        send(res, 200, await store.heartbeat(user.id, await readBody(req)));
        return;
      }
      if (req.method === "GET" && path === "/shop") {
        send(res, 200, { shop: await store.listShop() });
        return;
      }
      if (req.method === "POST" && path === "/shop/buy") {
        send(res, 400, { error: "PET_NO_SKU", message: "商店目录尚未上架" });
        return;
      }
      if (req.method === "POST" && path === "/bag/use") {
        send(res, 501, { error: "PET_BAD_ITEM", message: "云端用药信封已立，内容后填" });
        return;
      }
      if (req.method === "POST" && (path === "/jobs/start" || path === "/jobs/claim")) {
        send(res, 200, { ok: true, occupancy: path.endsWith("start") ? "working" : "idle", active: null });
        return;
      }
      if (req.method === "GET" && path === "/friends") {
        send(res, 200, { friends: [] });
        return;
      }
      if (req.method === "GET" && path === "/friends/lookup") {
        send(res, 200, { pet: null });
        return;
      }
      if (req.method === "POST" && (path === "/friends/invite" || path === "/friends/accept")) {
        send(res, 200, { ok: true, friends: [] });
        return;
      }
      if (req.method === "POST" && path === "/couple/invite") {
        send(res, 200, await store.coupleInvite(user.id, await readBody(req)));
        return;
      }
      if (req.method === "POST" && (path === "/couple/accept" || path === "/couple/unbind")) {
        send(res, 200, { ok: true, partner: null, occupancy: path.endsWith("unbind") ? "packing" : "idle" });
        return;
      }
      if (req.method === "GET" && path === "/lobby/presence") {
        send(res, 200, { presence: [] });
        return;
      }
      if (req.method === "POST" && path === "/lobby/emote") {
        send(res, 200, { ok: true });
        return;
      }
      if (req.method === "GET" && path === "/achievements") {
        try {
          const snap = await store.snapshot(user.id);
          send(res, 200, { achievements: snap.achievements || [] });
        } catch (error) {
          if (error.code === "PET_UNAUTH") throw error;
          send(res, 200, { achievements: [] });
        }
        return;
      }
      if (req.method === "GET" && path === "/loadout") {
        send(res, 200, { loadout: { scarf: null, collar: null, charm: null, paws: null, skin: "default" } });
        return;
      }
      if (req.method === "POST" && path === "/loadout") {
        send(res, 200, { ok: true, loadout: { scarf: null, collar: null, charm: null, paws: null, skin: "default" } });
        return;
      }
      if (req.method === "POST" && (path === "/games/session/start" || path === "/games/session/finish")) {
        const body = await readBody(req);
        if (path.endsWith("start") && body.game_id && !["catch_fish", "dumpling_stack", "yarn_run", "scarf_match"].includes(String(body.game_id))) {
          send(res, 400, { error: "PET_GAME_UNKNOWN", message: "没有这个游戏" });
          return;
        }
        send(res, 200, { ok: true, session: null, occupancy: path.endsWith("start") ? "gaming" : "idle" });
        return;
      }
      if (req.method === "POST" && path === "/visit/presence") {
        send(res, 200, await store.visitPresence(user.id));
        return;
      }
      send(res, 404, { error: "NOT_FOUND" });
    } catch (error) {
      const status = error.status || (error.code === "PET_UNAUTH" ? 401 : 400);
      send(res, status, { error: error.code || "PET_ERROR", message: error.message });
    }
  });
}

module.exports = { createServer, petError };
