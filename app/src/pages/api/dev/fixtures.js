import { generateCode } from "../../../lib/codes.js";
import { ITEMS } from "../../../data/items.js";
import { finalise, scoreAnswers } from "../../../lib/scoring.js";
import { addDays } from "../../../lib/retake.js";
import { hashPassword, passwordIterations, randomToken, sessionCookie, sha256 } from "../../../server/auth.js";
import { nowIso } from "../../../server/http.js";

export const prerender = false;

export async function POST({ request, locals }) {
  const env = locals.env;
  if (String(env.ALLOW_SIMULATED_PAYMENTS || "") !== "1" || !env.FIXTURE_PASSWORD) {
    return new Response("Not found", { status: 404 });
  }
  const db = locals.db;
  const now = nowIso();
  const email = String(env.FIXTURE_EMAIL || "member@example.com").trim().toLowerCase();
  let user = await db.first("SELECT * FROM users WHERE email = ?", email);
  if (!user) {
    const id = crypto.randomUUID();
    await db.run(
      "INSERT INTO users (id, email, password_hash, role, email_verified_at, created_at, last_sign_in_at) VALUES (?, ?, ?, 'member', ?, ?, ?)",
      id, email, await hashPassword(String(env.FIXTURE_PASSWORD), passwordIterations(env)), now, now, now,
    );
    user = await db.first("SELECT * FROM users WHERE id = ?", id);
  }
  const product = await db.first("SELECT * FROM products WHERE slug = 'soul-nine-journey'");
  let entitlement = await db.first(
    "SELECT * FROM entitlements WHERE user_id = ? AND product_id = ? AND revoked_at IS NULL",
    user.id, product.id,
  );
  if (!entitlement) {
    const purchaseId = crypto.randomUUID();
    await db.run(
      `INSERT INTO purchases (id, user_id, email, product_id, paystack_reference, list_price_zar_cents, discount_zar_cents, amount_zar_cents, status, paid_at, created_at)
       VALUES (?, ?, ?, ?, ?, 19900, 0, 19900, 'paid', ?, ?)`,
      purchaseId, user.id, email, product.id, `fixture_${user.id}`, addDays(now, -40), addDays(now, -40),
    );
    const entitlementId = crypto.randomUUID();
    await db.run(
      `INSERT INTO entitlements (id, user_id, product_id, source, purchase_id, granted_at, attempts_allowed, first_completed_at, retake_available_at)
       VALUES (?, ?, ?, 'purchase', ?, ?, 2, ?, ?)`,
      entitlementId, user.id, product.id, purchaseId, addDays(now, -40), addDays(now, -40), addDays(now, -10),
    );
    entitlement = await db.first("SELECT * FROM entitlements WHERE id = ?", entitlementId);
    const answers = {};
    for (const item of ITEMS) answers[item.id] = item.type === 6 ? 5 : item.type === 5 ? 3 : 2;
    const result = finalise(scoreAnswers(answers), []);
    const attemptId = crypto.randomUUID();
    await db.run(
      `INSERT INTO test_attempts (id, user_id, entitlement_id, attempt_no, kind, test_version, status, answers, tiebreak_answers, started_at, completed_at)
       VALUES (?, ?, ?, 1, 'first', '2026-12-draft-1', 'completed', ?, '[]', ?, ?)`,
      attemptId, user.id, entitlement.id, JSON.stringify(answers), addDays(now, -40), addDays(now, -40),
    );
    await db.run(
      `INSERT INTO test_results (id, attempt_id, user_id, core_type, wing, scores, clarity, tiebreak, test_version, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '2026-12-draft-1', ?)`,
      crypto.randomUUID(), attemptId, user.id, result.core, result.wing,
      JSON.stringify({ raw: result.raw, final: result.final }), result.clarity, addDays(now, -40),
    );
    const partial = {};
    ITEMS.slice(0, 3).forEach((item) => { partial[item.id] = 4; });
    await db.run(
      `INSERT INTO test_attempts (id, user_id, entitlement_id, attempt_no, kind, test_version, status, answers, tiebreak_answers, started_at)
       VALUES (?, ?, ?, 2, 'retake', '2026-12-draft-1', 'in_progress', ?, '[]', ?)`,
      crypto.randomUUID(), user.id, entitlement.id, JSON.stringify(partial), now,
    );
    const gift = generateCode("SN");
    await db.run(
      `INSERT INTO codes (id, code, kind, value_zar_cents, product_id, max_uses, uses_count, expires_at, status, buyer_user_id, slot_no, created_by, notes, created_at)
       VALUES (?, ?, 'reward_gift', 5000, ?, 1, 0, ?, 'active', ?, 1, 'system', 'Gift code', ?)`,
      crypto.randomUUID(), gift, product.id, addDays(now, 30), user.id, now,
    );
    await db.run(
      `INSERT INTO codes (id, code, kind, value_percent, product_id, max_uses, uses_count, status, created_by, notes, created_at)
       VALUES (?, 'PILOT20', 'percent', 20, ?, 10, 0, 'active', 'admin', 'Sample admin code', ?)`,
      crypto.randomUUID(), product.id, now,
    );
  }
  const token = randomToken();
  await db.run(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_token, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(), user.id, await sha256(token), randomToken(24), addDays(now, 2), now,
  );
  return new Response(JSON.stringify({ ok: true, email }), {
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": sessionCookie(token, 2 * 24 * 3600, request),
    },
  });
}
