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

export async function ensureSchema(d1, { applyIfMissing = false } = {}) {
  if (ready) return;
  const row = await d1.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").first();
  if (row) {
    ready = true;
    return;
  }
  // Deploy applies the migrations. Doing that work inside a request would
  // spend the free plan's CPU and subrequest budget on every cold start.
  if (!applyIfMissing) {
    const err = new Error("DATABASE_NOT_READY");
    err.code = "DATABASE_NOT_READY";
    throw err;
  }
  for (const statement of [...statements(initSql), ...statements(seedSql)]) {
    await d1.prepare(statement).run();
  }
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
