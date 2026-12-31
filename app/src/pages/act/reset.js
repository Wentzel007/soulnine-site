import { clientIp, hashPassword, passwordIterations, rateLimit, sameOrigin } from "../../server/auth.js";
import { nowIso, redirect, turnstileOk } from "../../server/http.js";
import { lookupToken } from "../../server/mail.js";

export const prerender = false;

export async function POST({ request, locals }) {
  if (!sameOrigin(request)) return redirect("/login?error=origin");
  const form = await request.formData();
  const token = String(form.get("token") || "");
  const password = String(form.get("password") || "");
  const again = String(form.get("again") || "");
  const db = locals.db;
  const ip = clientIp(request);
  const fail = `/reset?token=${encodeURIComponent(token)}`;
  if (!(await rateLimit(db, `setpass:${ip}`, 8, 15 * 60 * 1000))) return redirect(`${fail}&error=rate`);
  if (!(await turnstileOk(locals.env, form, ip))) return redirect(`${fail}&error=turnstile`);
  if (password.length < 10) return redirect(`${fail}&error=password`);
  if (password !== again) return redirect(`${fail}&error=mismatch`);
  const now = nowIso();
  let row = await lookupToken(db, token, "reset", now);
  if (!row) row = await lookupToken(db, token, "set_password", now);
  if (!row) return redirect("/forgot?error=token");
  await db.run("UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?", await hashPassword(password, passwordIterations(locals.env)), now, row.user_id);
  await db.run("UPDATE email_tokens SET used_at = ? WHERE id = ?", now, row.id);
  await db.run("DELETE FROM sessions WHERE user_id = ?", row.user_id);
  return redirect("/login?ok=password");
}
