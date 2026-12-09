import { isEmail, safeNext } from "../../lib/format.js";
import { clientIp, createSession, rateLimit, sameOrigin, sha256, sixDigit, verifyPassword } from "../../server/auth.js";
import { nowIso, redirect, turnstileOk } from "../../server/http.js";
import { adminOtpEmail } from "../../server/mail.js";

export const prerender = false;

export async function POST({ request, locals }) {
  if (!sameOrigin(request)) return redirect("/login?error=origin");
  const form = await request.formData();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const password = String(form.get("password") || "");
  const next = safeNext(String(form.get("next") || "/me"));
  const db = locals.db;
  const ip = clientIp(request);
  if (!(await rateLimit(db, `login:${ip}:${email}`, 8, 15 * 60 * 1000))) return redirect("/login?error=rate");
  if (!(await turnstileOk(locals.env, form, ip))) return redirect(`/login?error=turnstile&next=${encodeURIComponent(next)}`);
  const user = isEmail(email) ? await db.first("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL", email) : null;
  if (!user || !(await verifyPassword(password, user.password_hash))) return redirect(`/login?error=credentials&next=${encodeURIComponent(next)}`);
  await db.run("UPDATE users SET last_sign_in_at = ? WHERE id = ?", nowIso(), user.id);
  const created = await createSession(db, request, user);
  if (user.role === "admin") {
    const code = sixDigit();
    const now = nowIso();
    await db.run(
      `INSERT INTO email_tokens (id, token_hash, user_id, purpose, expires_at, created_at)
       VALUES (?, ?, ?, 'admin_otp', ?, ?)`,
      crypto.randomUUID(),
      await sha256(code),
      user.id,
      new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      now,
    );
    await adminOtpEmail(locals.env, db, { to: user.email, code });
    return redirect("/admin/verify", created.cookie);
  }
  return redirect(next.startsWith("/admin") ? "/me" : next, created.cookie);
}
