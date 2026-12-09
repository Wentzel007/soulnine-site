import { NEIGHBOURS } from "../../data/types.js";
import { generateCode } from "../../lib/codes.js";
import { addDays } from "../../lib/retake.js";
import { isEmail } from "../../lib/format.js";
import { audit, ownsCourse } from "../../server/access.js";
import { clearCookie, csrfOk, destroySession, hashPassword, passwordIterations, randomToken, sha256, verifyPassword } from "../../server/auth.js";
import { nowIso, redirect } from "../../server/http.js";

export const prerender = false;

export async function POST({ request, locals }) {
  if (!locals.user) return redirect("/login");
  const form = await request.formData();
  if (!csrfOk(request, locals.session, form)) return redirect("/account?error=csrf");
  const db = locals.db;
  const user = locals.user;
  const now = nowIso();
  const action = String(form.get("action") || "");

  if (action === "download") {
    const file = await db.first("SELECT * FROM files WHERE id = ? AND visibility = 'private' AND ready = 1", String(form.get("file") || ""));
    if (!file) return redirect("/me/downloads?error=file");
    const blocks = await db.all("SELECT lesson_id, data FROM blocks WHERE type = 'file'");
    let allowed = false;
    for (const block of blocks) {
      if (!String(block.data).includes(file.id)) continue;
      const lesson = await db.first("SELECT course_id FROM lessons WHERE id = ?", block.lesson_id);
      if (lesson && await ownsCourse(db, user.id, lesson.course_id, now)) allowed = true;
    }
    if (!allowed) return redirect("/me/downloads?error=forbidden");
    const token = randomToken();
    const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await db.run(
      "INSERT INTO download_tokens (token_hash, file_id, user_id, expires_at) VALUES (?, ?, ?, ?)",
      await sha256(token), file.id, user.id, expires,
    );
    return redirect(`/download/${token}`);
  }

  if (action === "gift") {
    const slot = Number(form.get("slot"));
    const rule = await db.first("SELECT * FROM reward_rules WHERE reward_key = 'gift_r50'");
    if (!rule || !Number(rule.enabled)) return redirect("/me/gifts?error=off");
    const done = await db.first("SELECT COUNT(*) AS n FROM test_attempts WHERE user_id = ? AND status = 'completed'", user.id);
    if (Number(done?.n || 0) < 1) return redirect("/me/gifts?error=giftwait");
    const slots = Number(rule.gift_slots) || 5;
    if (!Number.isInteger(slot) || slot < 1 || slot > slots) return redirect("/me/gifts?error=slot");
    const existing = await db.first(
      "SELECT id FROM codes WHERE buyer_user_id = ? AND kind = 'reward_gift' AND slot_no = ?",
      user.id, slot,
    );
    if (existing) return redirect("/me/gifts?error=slot");
    const product = await db.first("SELECT id FROM products WHERE slug = 'soul-nine-journey'");
    let code = "";
    for (let i = 0; i < 5; i++) {
      code = generateCode("SN");
      const clash = await db.first("SELECT id FROM codes WHERE code = ?", code);
      if (!clash) break;
    }
    await db.run(
      `INSERT INTO codes
        (id, code, kind, value_zar_cents, product_id, max_uses, uses_count, expires_at, status, buyer_user_id, slot_no, reward_rule_id, created_by, notes, created_at)
       VALUES (?, ?, 'reward_gift', ?, ?, 1, 0, ?, 'active', ?, ?, ?, 'system', 'Gift code', ?)`,
      crypto.randomUUID(), code, rule.discount_value, product?.id || null,
      addDays(now, Number(rule.validity_days) || 30), user.id, slot, rule.id, now,
    );
    return redirect("/me/gifts?ok=gift");
  }

  if (action === "name") {
    const name = String(form.get("name") || "").trim().slice(0, 80);
    await db.run("UPDATE users SET name = ? WHERE id = ?", name || null, user.id);
    return redirect("/account?ok=saved");
  }

  if (action === "password") {
    const row = await db.first("SELECT password_hash FROM users WHERE id = ?", user.id);
    const current = String(form.get("current") || "");
    const password = String(form.get("password") || "");
    const again = String(form.get("again") || "");
    if (!(await verifyPassword(current, row?.password_hash))) return redirect("/account?error=current");
    if (password.length < 10) return redirect("/account?error=password");
    if (password !== again) return redirect("/account?error=mismatch");
    await db.run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(password, passwordIterations(locals.env)), user.id);
    return redirect("/account?ok=password");
  }

  if (action === "claim") {
    const code = String(form.get("code") || "").trim().toLowerCase();
    const match = /^([1-9])w([1-9])$/.exec(code);
    if (!match || !NEIGHBOURS[Number(match[1])]?.includes(Number(match[2]))) return redirect("/account?error=claim");
    await db.run(
      "INSERT INTO free_quiz_claims (id, user_id, code, claimed_at) VALUES (?, ?, ?, ?)",
      crypto.randomUUID(), user.id, code, now,
    );
    return redirect("/account?ok=claimed");
  }

  if (action === "consent") {
    if (form.get("agree") !== "yes") return redirect("/me/course/christian-path?error=consent");
    await db.run("UPDATE users SET christian_consent_at = ? WHERE id = ?", now, user.id);
    return redirect("/me/course/christian-path?ok=consent");
  }

  if (action === "progress") {
    const lessonId = String(form.get("lesson") || "");
    const lesson = await db.first("SELECT * FROM lessons WHERE id = ?", lessonId);
    if (!lesson || !(await ownsCourse(db, user.id, lesson.course_id, now))) return redirect("/me?error=forbidden");
    await db.run(
      `INSERT INTO lesson_progress (user_id, lesson_id, completed_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id, lesson_id) DO UPDATE SET completed_at = excluded.completed_at`,
      user.id, lessonId, now,
    );
    return redirect(`/me/lesson/${lessonId}?ok=progress`);
  }

  if (action === "delete") {
    if (String(form.get("confirm") || "") !== "DELETE") return redirect("/account?error=delete");
    const anon = `deleted+${user.id}@invalid`;
    await db.run(
      `UPDATE users SET email = ?, name = NULL, password_hash = NULL, deleted_at = ?, christian_consent_at = NULL, deletion_requested_at = ? WHERE id = ?`,
      anon, now, now, user.id,
    );
    await db.run("DELETE FROM test_results WHERE user_id = ?", user.id);
    await db.run("DELETE FROM test_attempts WHERE user_id = ?", user.id);
    await db.run("DELETE FROM email_contacts WHERE email = ?", user.email);
    await db.run("UPDATE purchases SET email = ? WHERE user_id = ?", anon, user.id);
    await destroySession(db, request);
    await audit(db, null, "delete-account", user.id, "member requested deletion");
    return redirect("/?ok=deleted", clearCookie(request));
  }

  return redirect("/account");
}
