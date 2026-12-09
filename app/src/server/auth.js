import { isPreview } from "./http.js";

// Production stays at 210,000. Measured here at about 26ms, and on Workers
// that is several times the free plan's 10ms CPU limit, so production needs
// the paid plan. The preview uses 5,000 only when PREVIEW=1 (about 1ms here).
export const PRODUCTION_ITERATIONS = 210000;
export const PREVIEW_ITERATIONS = 5000;

export function passwordIterations(env) {
  return isPreview(env) ? PREVIEW_ITERATIONS : PRODUCTION_ITERATIONS;
}

function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(text) {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64url(bytes) {
  return b64(bytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
  return new Uint8Array(bits);
}

export function randomToken(size = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(size)));
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password, iterations = PRODUCTION_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, iterations);
  return `pbkdf2$${iterations}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword(password, stored) {
  if (!stored) return false;
  const [scheme, iter, saltB64, hashB64] = String(stored).split("$");
  if (scheme !== "pbkdf2" || !iter || !saltB64 || !hashB64) return false;
  const actual = await pbkdf2(password, fromB64(saltB64), Number(iter));
  const expected = fromB64(hashB64);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

export function sixDigit() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

export function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export function sessionCookie(token, maxAge, request) {
  const secure = new URL(request.url).protocol === "https:";
  return [
    `sn_session=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ].filter(Boolean).join("; ");
}

export function clearCookie(request) {
  return sessionCookie("", 0, request);
}

export async function createSession(db, request, user) {
  const token = randomToken();
  const csrf = randomToken(24);
  const now = new Date();
  const hours = user.role === "admin" ? 12 : 24 * 30;
  const expires = new Date(now.getTime() + hours * 3600 * 1000).toISOString();
  await db.run(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_token, admin_verified_at, expires_at, created_at)
     VALUES (?, ?, ?, ?, NULL, ?, ?)`,
    crypto.randomUUID(),
    user.id,
    await sha256(token),
    csrf,
    expires,
    now.toISOString(),
  );
  return { cookie: sessionCookie(token, hours * 3600, request), csrf };
}

export async function readSession(db, request) {
  const token = readCookie(request, "sn_session");
  if (!token) return null;
  const row = await db.first(
    `SELECT s.id, s.user_id, s.csrf_token, s.admin_verified_at, s.expires_at,
            u.email, u.name, u.role, u.christian_consent_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.deleted_at IS NULL`,
    await sha256(token),
    new Date().toISOString(),
  );
  if (!row) return null;
  return {
    id: row.id,
    csrf_token: row.csrf_token,
    admin_verified_at: row.admin_verified_at,
    expires_at: row.expires_at,
    user: {
      id: row.user_id,
      email: row.email,
      name: row.name,
      role: row.role,
      christian_consent_at: row.christian_consent_at,
    },
  };
}

export async function destroySession(db, request) {
  const token = readCookie(request, "sn_session");
  if (token) await db.run("DELETE FROM sessions WHERE token_hash = ?", await sha256(token));
}

export function sameOrigin(request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin) return new URL(origin).host === url.host;
  const referer = request.headers.get("referer");
  if (referer) {
    try { return new URL(referer).host === url.host; } catch { return false; }
  }
  return false;
}

export function csrfOk(request, session, form) {
  if (!session || !sameOrigin(request)) return false;
  const token = String(form.get("csrf") || "");
  const expected = session.csrf_token || "";
  if (!token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function rateLimit(db, key, limit, windowMs, now = new Date().toISOString()) {
  const row = await db.first("SELECT window_start, count FROM rate_limits WHERE key = ?", key);
  const nowMs = Date.parse(now);
  if (!row || nowMs - Date.parse(row.window_start) > windowMs) {
    await db.run(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`,
      key,
      now,
    );
    return true;
  }
  if (Number(row.count) >= limit) return false;
  await db.run("UPDATE rate_limits SET count = count + 1 WHERE key = ?", key);
  return true;
}

export function clientIp(request) {
  return request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "local";
}
