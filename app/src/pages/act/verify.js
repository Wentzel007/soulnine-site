import { csrfOk, rateLimit, sha256 } from "../../server/auth.js";
import { nowIso, redirect } from "../../server/http.js";

export const prerender = false;

export async function POST({ request, locals }) {
  const session = locals.session;
  if (!session || session.user.role !== "admin") return redirect("/login?next=/admin");
  const form = await request.formData();
  if (!csrfOk(request, session, form)) return redirect("/admin/verify?error=csrf");
  const db = locals.db;
  if (!(await rateLimit(db, `otp:${session.id}`, 6, 10 * 60 * 1000))) return redirect("/admin/verify?error=rate");
  const code = String(form.get("code") || "").replace(/\D/g, "");
  const now = nowIso();
  const row = await db.first(
    `SELECT * FROM email_tokens
     WHERE user_id = ? AND purpose = 'admin_otp' AND used_at IS NULL AND expires_at > ?
     ORDER BY created_at DESC LIMIT 1`,
    session.user.id,
    now,
  );
  if (!row || (await sha256(code)) !== row.token_hash) return redirect("/admin/verify?error=otp");
  await db.run("UPDATE email_tokens SET used_at = ? WHERE id = ?", now, row.id);
  await db.run("UPDATE sessions SET admin_verified_at = ? WHERE id = ?", now, session.id);
  return redirect("/admin");
}
