import { normaliseCode, quote } from "../../lib/pricing.js";
import { isEmail } from "../../lib/format.js";
import { initializeTransaction } from "../../lib/paystack.js";
import { applySuccessfulPayment } from "../../lib/fulfill.js";
import { activeEntitlement, productBySlug } from "../../server/access.js";
import { clientIp, rateLimit, sameOrigin } from "../../server/auth.js";
import { canSimulate, nowIso, redirect, turnstileOk } from "../../server/http.js";
import { welcomeEmail } from "../../server/mail.js";

export const prerender = false;

function back(slug, email, code, code2, extra) {
  const params = new URLSearchParams();
  if (email) params.set("email", email);
  if (code) params.set("code", code);
  if (code2) params.set("code2", code2);
  if (extra) params.set("error", extra);
  const q = params.toString();
  return redirect(`/buy/${slug}${q ? `?${q}` : ""}`);
}

export async function POST({ request, locals }) {
  if (!sameOrigin(request)) return redirect("/?error=origin");
  const form = await request.formData();
  const slug = String(form.get("slug") || "").replace(/[^a-z0-9-]/g, "");
  const email = String(form.get("email") || locals.user?.email || "").trim().toLowerCase();
  const code = normaliseCode(form.get("code"));
  const code2 = normaliseCode(form.get("code2"));
  const intent = String(form.get("intent") || "pay");
  const db = locals.db;
  const now = nowIso();
  const product = await productBySlug(db, slug);
  if (!product || product.status !== "live") return redirect("/?error=missing");
  if (!isEmail(email)) return back(slug, email, code, code2, "email");
  if (locals.user && locals.user.email !== email) return back(slug, locals.user.email, code, code2, "email");

  const rows = [];
  for (const text of [code, code2].filter(Boolean)) {
    const row = await db.first("SELECT * FROM codes WHERE code = ?", text);
    if (!row) return back(slug, email, code, code2, "unknown");
    rows.push(row);
  }
  const priced = quote(product.price_zar_cents, rows, { productId: product.id, now });
  if (!priced.ok) return back(slug, email, code, code2, priced.reason);
  if (intent !== "pay") return back(slug, email, code, code2, "");

  const ip = clientIp(request);
  if (!(await rateLimit(db, `buy:${ip}`, 12, 60 * 60 * 1000))) return back(slug, email, code, code2, "rate");
  if (!(await turnstileOk(locals.env, form, ip))) return back(slug, email, code, code2, "turnstile");

  const existing = await db.first("SELECT id FROM users WHERE email = ? AND deleted_at IS NULL", email);
  if (existing && await activeEntitlement(db, existing.id, product.id, now)) return back(slug, email, code, code2, "owned");

  const purchaseId = crypto.randomUUID();
  const reference = priced.skipPaystack ? `free_${crypto.randomUUID()}` : `sn_${crypto.randomUUID().replace(/-/g, "")}`;
  await db.run(
    `INSERT INTO purchases
      (id, user_id, email, product_id, paystack_reference, list_price_zar_cents, discount_zar_cents, amount_zar_cents, currency, status, code_ids, discount_detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ZAR', 'pending', ?, ?, ?)`,
    purchaseId,
    locals.user?.id || existing?.id || null,
    email,
    product.id,
    reference,
    priced.listPriceCents,
    priced.discountCents,
    priced.chargeCents,
    JSON.stringify(priced.lines.map((line) => line.id)),
    JSON.stringify(priced.lines),
    now,
  );

  if (priced.skipPaystack || canSimulate(locals.env)) {
    const result = await applySuccessfulPayment(db, {
      reference,
      amountCents: priced.chargeCents,
      currency: "ZAR",
      now,
      requireAllCodes: priced.skipPaystack,
    });
    if (!result.ok) return back(slug, email, code, code2, result.reason === "code" ? "used" : "pay");
    const user = await db.first("SELECT * FROM users WHERE id = ?", result.user.id);
    await welcomeEmail(locals.env, db, { user, isNew: result.isNew, appUrl: locals.env.APP_URL });
    return redirect(`/thanks?ref=${encodeURIComponent(reference)}`);
  }

  const secret = locals.env.PAYSTACK_SECRET_KEY;
  const started = await initializeTransaction(fetch, {
    secret,
    email,
    amountCents: priced.chargeCents,
    reference,
    callbackUrl: `${String(locals.env.APP_URL || "").replace(/\/$/, "")}/thanks?ref=${encodeURIComponent(reference)}`,
  });
  if (!started.ok) {
    await db.run("UPDATE purchases SET status = 'failed', problem = ? WHERE id = ?", started.message, purchaseId);
    return back(slug, email, code, code2, "pay");
  }
  return redirect(started.authorizationUrl);
}
