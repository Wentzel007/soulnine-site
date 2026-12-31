import { isEmail } from "../../lib/format.js";
import { clientIp, rateLimit, sameOrigin } from "../../server/auth.js";
import { devMail, redirect, turnstileOk } from "../../server/http.js";
import { resetEmail } from "../../server/mail.js";

export const prerender = false;

export async function POST({ request, locals }) {
  if (!sameOrigin(request)) return redirect("/forgot?error=origin");
  const form = await request.formData();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const db = locals.db;
  const ip = clientIp(request);
  if (!(await rateLimit(db, `reset:${ip}`, 6, 60 * 60 * 1000))) return redirect("/forgot?error=rate");
  if (!(await turnstileOk(locals.env, form, ip))) return redirect("/forgot?error=turnstile");
  if (isEmail(email)) {
    const user = await db.first("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL", email);
    if (user) await resetEmail(locals.env, db, user, request);
  }
  if (devMail(locals.env) && isEmail(email)) {
    return redirect(`/forgot?ok=sent&email=${encodeURIComponent(email)}`);
  }
  return redirect("/forgot?ok=sent");
}
