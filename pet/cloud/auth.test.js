"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { accountIdFromPayload, authOrigins, introspect } = require("./auth");

test("account id accepts string and numeric user ids", () => {
  assert.equal(accountIdFromPayload({ user: { id: " u-1 " } }), "u-1");
  assert.equal(accountIdFromPayload({ data: { user: { id: 42 } } }), "42");
  assert.equal(accountIdFromPayload({ user: { userId: "abc" } }), "abc");
  assert.equal(accountIdFromPayload({ ok: true }), "");
});

test("auth origins fall back to the public host when the configured origin has a path", () => {
  const origins = authOrigins({
    headers: { host: "api.sinnauze.cn", "x-forwarded-proto": "https" }
  }, "https://api.sinnauze.cn/v1");
  assert.ok(origins.includes("https://api.sinnauze.cn/v1"));
  assert.ok(origins.includes("https://api.sinnauze.cn"));
  assert.ok(origins.indexOf("https://api.sinnauze.cn/v1") < origins.indexOf("https://api.sinnauze.cn"));
});

test("introspect uses the public auth endpoint after the configured origin rejects the token", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (!String(url).startsWith("https://api.sinnauze.cn/")) {
      return { ok: false, status: 404, json: async () => ({ status: 404 }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, data: { user: { id: 7 } } })
    };
  };
  const user = await introspect({
    headers: {
      authorization: "Bearer desktop-token",
      host: "api.sinnauze.cn",
      "x-forwarded-proto": "https",
      "x-desktop-device-id": "device-1"
    }
  }, fetchImpl, "https://internal.example/v1");
  assert.equal(user.id, "7");
  assert.ok(calls.some((url) => url === "https://api.sinnauze.cn/api/desktop/auth/me"));
});
