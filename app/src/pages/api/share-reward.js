import { generateCode } from "../../lib/codes.js";
import { isEmail, whenSA, zar } from "../../lib/format.js";
import { addDays } from "../../lib/retake.js";
import { clientIp, rateLimit } from "../../server/auth.js";
import { devMail, nowIso } from "../../server/http.js";
import { shareCodeEmail } from "../../server/mail.js";

export const prerender = false;

function allowOrigin(request, env) {
  const origin = request.headers.get("origin") || "";
  const allowed = new Set([
    env.PUBLIC_SITE_URL,
    "https://soulnine.app",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
  ].filter(Boolean));
  if (!allowed.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export async function OPTIONS({ request, locals }) {
  return new Response(null, { status: 204, headers: allowOrigin(request, locals.env) });
}

export async function GET({ request, locals }) {
  const headers = allowOrigin(request, locals.env);
  const rule = await locals.db.first("SELECT * FROM reward_rules WHERE reward_key = 'share_r40'");
  const enabled = Boolean(rule && Number(rule.enabled));
  const amount = rule ? Number(rule.discount_value) : 4000;
  return json({
    enabled,
    amountZar: Math.round(amount / 100),
    line: enabled ? `Share this and get ${zar(amount)} off the full test.` : "",
  }, 200, headers);
}

export async function POST({ request, locals }) {
  const headers = allowOrigin(request, locals.env);
  if (!headers["Access-Control-Allow-Origin"] && request.headers.get("origin")) {
    return json({ ok: false, message: "This page cannot ask for a code." }, 403, headers);
  }
  const db = locals.db;
  const ip = clientIp(request);
  if (!(await rateLimit(db, `share:${ip}`, 8, 60 * 60 * 1000))) {
    return json({ ok: false, message: "Please wait a little, then try again." }, 429, headers);
  }
  let body = {};
  try { body = await request.json(); } catch { body = {}; }
  const email = String(body.email || "").trim().toLowerCase();
  const news = body.newsOptIn === true || body.newsOptIn === "true" || body.newsOptIn === "on";
  if (!isEmail(email)) return json({ ok: false, message: "Enter the email address where we should send the code." }, 400, headers);
  const rule = await db.first("SELECT * FROM reward_rules WHERE reward_key = 'share_r40'");
  if (!rule || !Number(rule.enabled)) return json({ ok: false, message: "This thank-you is turned off at the moment." }, 403, headers);
  const now = nowIso();
  const contactId = crypto.randomUUID();
  await db.run(
    `INSERT INTO email_contacts (id, email, source, purpose_note, news_opt_in, created_at, updated_at)
     VALUES (?, ?, 'free_test_share', 'We will email your code', ?, ?, ?)`,
    contactId, email, news ? 1 : 0, now, now,
  );
  const product = await db.first("SELECT id FROM products WHERE slug = 'soul-nine-journey'");
  let code = generateCode("SN");
  for (let i = 0; i < 5; i++) {
    const clash = await db.first("SELECT id FROM codes WHERE code = ?", code);
    if (!clash) break;
    code = generateCode("SN");
  }
  const expires = addDays(now, Number(rule.validity_days) || 30);
  await db.run(
    `INSERT INTO codes
      (id, code, kind, value_zar_cents, product_id, max_uses, uses_count, expires_at, status, issued_to_email_id, reward_rule_id, created_by, notes, created_at)
     VALUES (?, ?, 'reward_share', ?, ?, 1, 0, ?, 'active', ?, ?, 'system', 'Free-test share reward', ?)`,
    crypto.randomUUID(), code, rule.discount_value, product?.id || null, expires, contactId, rule.id, now,
  );
  await shareCodeEmail(locals.env, db, { to: email, code, expires, amountCents: rule.discount_value, news, request });
  const message = devMail(locals.env)
    ? `Preview only. Your code is ${code}. It expires ${whenSA(expires)}. No email was sent.`
    : "Your code is on its way. Check your email.";
  return json({ ok: true, message }, 200, headers);
}
