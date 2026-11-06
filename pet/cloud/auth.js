"use strict";

function petError(code, message, status = 400) {
  const error = new Error(message || code);
  error.code = code;
  error.status = status;
  return error;
}

function bearerToken(req) {
  const header = String(req.headers.authorization || req.headers.Authorization || "");
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function headerValue(value) {
  if (Array.isArray(value)) return headerValue(value[0]);
  return String(value || "").trim();
}

function accountIdFromPayload(payload) {
  const user = payload?.user || payload?.data?.user || payload?.data || payload;
  const raw = user?.id ?? user?.userId ?? user?.user_id ?? user?.sub ?? user?.accountId ?? user?.account_id;
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (typeof raw === "number" && Number.isFinite(raw)) return String(Math.trunc(raw));
  return "";
}

function pushOrigin(origins, value) {
  const normalized = String(value || "").trim().replace(/\/+$/u, "");
  if (!normalized || origins.includes(normalized)) return;
  origins.push(normalized);
}

function authOrigins(req, authOrigin) {
  const origins = [];
  pushOrigin(origins, authOrigin);
  pushOrigin(origins, process.env.AUTH_ORIGIN);
  pushOrigin(origins, process.env.PET_AUTH_ORIGIN);
  for (const origin of [...origins]) {
    try {
      pushOrigin(origins, new URL(origin).origin);
    } catch {
      // ignore a non-URL auth origin
    }
  }
  const host = headerValue(req.headers["x-forwarded-host"] || req.headers.host).split(",")[0].trim();
  if (host && !/^(127\.|10\.|localhost)/i.test(host)) {
    const proto = headerValue(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim() || "https";
    pushOrigin(origins, `${proto}://${host}`);
  }
  return origins;
}

function authHeaders(req, token) {
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  for (const [key, value] of Object.entries(req.headers || {})) {
    const name = key.toLowerCase();
    if (!name.startsWith("x-desktop-")) continue;
    const text = headerValue(value);
    if (text) headers[key] = text;
  }
  const forwarded = headerValue(req.headers["x-forwarded-for"] || req.socket?.remoteAddress);
  if (forwarded) headers["X-Forwarded-For"] = forwarded.split(",")[0].trim();
  const realIp = headerValue(req.headers["x-real-ip"] || forwarded);
  if (realIp) headers["X-Real-IP"] = realIp.split(",")[0].trim();
  return headers;
}

async function introspect(req, fetchImpl, authOrigin) {
  const token = bearerToken(req);
  if (!token) throw petError("PET_UNAUTH", "未登录", 401);
  const origins = authOrigins(req, authOrigin);
  if (!origins.length) throw petError("PET_UNAUTH", "未配置认证源", 401);
  for (const origin of origins) {
    try {
      const response = await fetchImpl(`${origin}/api/desktop/auth/me`, {
        method: "GET",
        headers: authHeaders(req, token)
      });
      const payload = await response.json().catch(() => ({}));
      const id = accountIdFromPayload(payload);
      if (response.ok && id) return { id, token, raw: payload };
    } catch {
      // A bad configured origin must not hide the public gateway auth.
    }
  }
  throw petError("PET_UNAUTH", "登录已失效", 401);
}

module.exports = {
  petError,
  bearerToken,
  accountIdFromPayload,
  authOrigins,
  introspect
};
