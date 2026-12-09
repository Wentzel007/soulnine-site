import initSql from "../../migrations/0001_init.sql?raw";
import seedSql from "../../migrations/0002_seed.sql?raw";
import { hashPassword, passwordIterations } from "./auth.js";

let ready = false;

function statements(sql) {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

async function applyScript(d1, sql) {
  const list = statements(sql);
  const body = list.join(";\n");
  // One exec call, so a cold start stays inside the free plan's subrequest limit.
  // The statements are CREATE IF NOT EXISTS and INSERT OR IGNORE, so the deploy
  // command can apply the same files afterwards without harm.
  if (typeof d1.exec === "function") {
    try {
      await d1.exec(body);
      return;
    } catch { /* some local drivers reject a multi-statement exec */ }
  }
  for (const statement of list) await d1.prepare(statement).run();
}

export async function ensureSchema(d1) {
  if (ready) return;
  const row = await d1.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").first();
  if (row) {
    ready = true;
    return;
  }
  await applyScript(d1, initSql);
  await applyScript(d1, seedSql);
  ready = true;
}

export async function ensureAdmin(db, env) {
  const existing = await db.first("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1");
  if (existing) return;
  const email = String(env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(env.ADMIN_PASSWORD || "");
  if (!email || password.length < 10) return;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO users (id, email, password_hash, role, email_verified_at, created_at)
     VALUES (?, ?, ?, 'admin', ?, ?)`,
    crypto.randomUUID(),
    email,
    await hashPassword(password, passwordIterations(env)),
    now,
    now,
  );
}
