import { generateCode, isWellFormedCode } from "../../lib/codes.js";
import { randsToCents } from "../../lib/format.js";
import { applySuccessfulPayment } from "../../lib/fulfill.js";
import { paymentMatches, verifyTransaction } from "../../lib/paystack.js";
import { adminResetAllowance } from "../../lib/retake.js";
import { isEmail } from "../../lib/format.js";
import { audit } from "../../server/access.js";
import { csrfOk } from "../../server/auth.js";
import { appBase, nowIso, redirect } from "../../server/http.js";
import { welcomeEmail } from "../../server/mail.js";

export const prerender = false;

function stay(request, fallback) {
  try {
    const url = new URL(request.headers.get("referer") || fallback);
    if (url.host !== new URL(request.url).host) return fallback;
    return url.pathname + url.search;
  } catch {
    return fallback;
  }
}

function flag(path, key, value) {
  const url = new URL(path, "http://local");
  url.searchParams.delete("error");
  url.searchParams.delete("ok");
  url.searchParams.set(key, value);
  return url.pathname + url.search;
}

function slugify(text) {
  return String(text || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

function blockData(type, form) {
  if (type === "richtext") return { markdown: String(form.get("markdown") || "") };
  if (type === "callout") return { tone: form.get("tone") === "warning" ? "warning" : "note", text: String(form.get("text") || "") };
  if (type === "image") return { fileId: String(form.get("fileId") || ""), alt: String(form.get("alt") || ""), caption: String(form.get("caption") || "") };
  if (type === "video") return { youtubeId: String(form.get("youtubeId") || ""), caption: String(form.get("caption") || "") };
  if (type === "file") return { fileId: String(form.get("fileId") || ""), label: String(form.get("label") || "") };
  if (type === "test") return { test: "soulnine-journey", label: String(form.get("label") || "Start the in-depth test") };
  if (type === "type_video") {
    const videos = {};
    for (let n = 1; n <= 9; n++) videos[String(n)] = String(form.get(`video_${n}`) || "");
    return { test: "soulnine-journey", videos, fallback: String(form.get("fallback") || "") };
  }
  return {};
}

async function renumber(db, table, parentColumn, parentId) {
  const rows = await db.all(`SELECT id FROM ${table} WHERE ${parentColumn} = ? ORDER BY position, id`, parentId);
  for (let i = 0; i < rows.length; i++) await db.run(`UPDATE ${table} SET position = ? WHERE id = ?`, i, rows[i].id);
}

export async function POST({ request, locals }) {
  const session = locals.session;
  if (!session || session.user.role !== "admin" || !session.admin_verified_at) return redirect("/login?next=/admin");
  const form = await request.formData();
  const back = stay(request, "/admin");
  if (!csrfOk(request, session, form)) return redirect(flag(back, "error", "csrf"));
  const db = locals.db;
  const admin = session.user;
  const now = nowIso();
  const action = String(form.get("action") || "");

  if (action === "save-course") {
    const id = String(form.get("id") || "");
    const title = String(form.get("title") || "").trim().slice(0, 120);
    const slug = slugify(form.get("slug") || title);
    if (!title || !slug) return redirect(flag(back, "error", "slug"));
    const summary = String(form.get("summary") || "").slice(0, 500);
    const status = form.get("status") === "published" ? "published" : "draft";
    const consent = form.get("consent") === "religious" ? "religious" : "";
    if (id) {
      await db.run("UPDATE courses SET title = ?, slug = ?, summary = ?, status = ?, consent = ? WHERE id = ?", title, slug, summary, status, consent, id);
      await audit(db, admin.id, "save-course", id, title);
      return redirect(flag(`/admin/courses/${id}`, "ok", "saved"));
    }
    const newId = crypto.randomUUID();
    await db.run(
      "INSERT INTO courses (id, slug, title, summary, consent, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      newId, slug, title, summary, consent, status, now,
    );
    await audit(db, admin.id, "create-course", newId, title);
    return redirect(`/admin/courses/${newId}?ok=saved`);
  }

  if (action === "add-lesson" || action === "save-lesson" || action === "delete-lesson" || action === "move-lesson") {
    const courseId = String(form.get("course") || "");
    if (action === "add-lesson") {
      const title = String(form.get("title") || "").trim().slice(0, 120);
      const slug = slugify(title);
      if (!title || !slug) return redirect(flag(back, "error", "missing"));
      const max = await db.first("SELECT COALESCE(MAX(position), -1) AS n FROM lessons WHERE course_id = ?", courseId);
      const id = crypto.randomUUID();
      await db.run(
        "INSERT INTO lessons (id, course_id, title, slug, position, status) VALUES (?, ?, ?, ?, ?, 'draft')",
        id, courseId, title, slug, Number(max?.n) + 1,
      );
      return redirect(`/admin/lessons/${id}?ok=saved`);
    }
    const lessonId = String(form.get("lesson") || "");
    if (action === "save-lesson") {
      const title = String(form.get("title") || "").trim().slice(0, 120);
      const slug = slugify(form.get("slug") || title);
      const status = form.get("status") === "published" ? "published" : "draft";
      await db.run("UPDATE lessons SET title = ?, slug = ?, status = ? WHERE id = ?", title, slug, status, lessonId);
      return redirect(flag(`/admin/lessons/${lessonId}`, "ok", "saved"));
    }
    if (action === "delete-lesson") {
      await db.run("DELETE FROM blocks WHERE lesson_id = ?", lessonId);
      await db.run("DELETE FROM lessons WHERE id = ?", lessonId);
      await audit(db, admin.id, "delete-lesson", lessonId, "");
      return redirect(`/admin/courses/${courseId}?ok=saved`);
    }
    const lessons = await db.all("SELECT id FROM lessons WHERE course_id = ? ORDER BY position, id", courseId);
    const index = lessons.findIndex((row) => row.id === lessonId);
    const swap = index + (form.get("direction") === "up" ? -1 : 1);
    if (index >= 0 && swap >= 0 && swap < lessons.length) {
      const copy = lessons.slice();
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
      for (let i = 0; i < copy.length; i++) await db.run("UPDATE lessons SET position = ? WHERE id = ?", i, copy[i].id);
    }
    return redirect(`/admin/courses/${courseId}?ok=saved`);
  }

  if (action === "add-block" || action === "save-block" || action === "delete-block" || action === "move-block") {
    const lessonId = String(form.get("lesson") || "");
    if (action === "add-block") {
      const type = String(form.get("type") || "richtext");
      const allowed = ["richtext", "image", "video", "file", "callout", "type_video", "test"];
      if (!allowed.includes(type)) return redirect(flag(back, "error", "missing"));
      const max = await db.first("SELECT COALESCE(MAX(position), -1) AS n FROM blocks WHERE lesson_id = ?", lessonId);
      await db.run(
        "INSERT INTO blocks (id, lesson_id, position, type, data) VALUES (?, ?, ?, ?, ?)",
        crypto.randomUUID(), lessonId, Number(max?.n) + 1, type, JSON.stringify(blockData(type, form)),
      );
      return redirect(flag(`/admin/lessons/${lessonId}`, "ok", "saved"));
    }
    const blockId = String(form.get("block") || "");
    const block = await db.first("SELECT * FROM blocks WHERE id = ?", blockId);
    if (!block) return redirect("/admin?error=missing");
    if (action === "save-block") {
      await db.run("UPDATE blocks SET data = ? WHERE id = ?", JSON.stringify(blockData(block.type, form)), blockId);
      return redirect(flag(`/admin/lessons/${block.lesson_id}`, "ok", "saved"));
    }
    if (action === "delete-block") {
      await db.run("DELETE FROM blocks WHERE id = ?", blockId);
      await renumber(db, "blocks", "lesson_id", block.lesson_id);
      return redirect(flag(`/admin/lessons/${block.lesson_id}`, "ok", "saved"));
    }
    const blocks = await db.all("SELECT id FROM blocks WHERE lesson_id = ? ORDER BY position, id", block.lesson_id);
    const index = blocks.findIndex((row) => row.id === blockId);
    const swap = index + (form.get("direction") === "up" ? -1 : 1);
    if (index >= 0 && swap >= 0 && swap < blocks.length) {
      const copy = blocks.slice();
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
      for (let i = 0; i < copy.length; i++) await db.run("UPDATE blocks SET position = ? WHERE id = ?", i, copy[i].id);
    }
    return redirect(flag(`/admin/lessons/${block.lesson_id}`, "ok", "saved"));
  }

  if (action === "save-product") {
    const id = String(form.get("id") || "");
    const name = String(form.get("name") || "").trim().slice(0, 120);
    const slug = slugify(form.get("slug") || name);
    const cents = randsToCents(form.get("price"));
    if (!name || !slug || cents == null) return redirect(flag(back, "error", "missing"));
    const summary = String(form.get("summary") || "").slice(0, 500);
    const usd = String(form.get("usd") || "").slice(0, 40);
    const status = form.get("status") === "live" ? "live" : "hidden";
    const kind = ["journey", "course", "bundle", "link"].includes(String(form.get("kind"))) ? String(form.get("kind")) : "course";
    if (id) {
      await db.run(
        "UPDATE products SET name = ?, slug = ?, summary = ?, price_zar_cents = ?, usd_label = ?, status = ?, kind = ? WHERE id = ?",
        name, slug, summary, cents, usd, status, kind, id,
      );
      await audit(db, admin.id, "save-product", id, name);
      return redirect(flag(`/admin/products/${id}`, "ok", "saved"));
    }
    const newId = crypto.randomUUID();
    await db.run(
      "INSERT INTO products (id, slug, name, summary, kind, price_zar_cents, usd_label, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      newId, slug, name, summary, kind, cents, usd, status, now,
    );
    return redirect(`/admin/products/${newId}?ok=saved`);
  }

  if (action === "add-item") {
    const productId = String(form.get("product") || "");
    const itemType = String(form.get("item_type") || "");
    const max = await db.first("SELECT COALESCE(MAX(position), -1) AS n FROM product_items WHERE product_id = ?", productId);
    const position = Number(max?.n) + 1;
    if (itemType === "link") {
      await db.run(
        "INSERT INTO product_items (id, product_id, item_type, item_id, link_url, link_label, position) VALUES (?, ?, 'link', ?, ?, ?, ?)",
        crypto.randomUUID(), productId, slugify(form.get("link_label")) || "link", String(form.get("link_url") || ""), String(form.get("link_label") || ""), position,
      );
    } else if (itemType === "course" || itemType === "test") {
      await db.run(
        "INSERT INTO product_items (id, product_id, item_type, item_id, position) VALUES (?, ?, ?, ?, ?)",
        crypto.randomUUID(), productId, itemType, String(form.get("item_id") || ""), position,
      );
    }
    return redirect(flag(`/admin/products/${productId}`, "ok", "saved"));
  }

  if (action === "delete-item") {
    const item = await db.first("SELECT * FROM product_items WHERE id = ?", String(form.get("item") || ""));
    if (item) await db.run("DELETE FROM product_items WHERE id = ?", item.id);
    return redirect(flag(item ? `/admin/products/${item.product_id}` : "/admin/products", "ok", "saved"));
  }

  if (action === "grant") {
    const email = String(form.get("email") || "").trim().toLowerCase();
    const productId = String(form.get("product") || "");
    if (!isEmail(email)) return redirect(flag(back, "error", "email"));
    let user = await db.first("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL", email);
    let isNew = false;
    if (!user) {
      const id = crypto.randomUUID();
      await db.run("INSERT INTO users (id, email, role, created_at) VALUES (?, ?, 'member', ?)", id, email, now);
      user = await db.first("SELECT * FROM users WHERE id = ?", id);
      isNew = true;
    }
    const end = String(form.get("expires") || "");
    const expires = end ? new Date(end).toISOString() : null;
    await db.run(
      `INSERT INTO entitlements (id, user_id, product_id, source, granted_by, note, granted_at, expires_at, attempts_allowed)
       VALUES (?, ?, ?, 'manual', ?, ?, ?, ?, 2)`,
      crypto.randomUUID(), user.id, productId, admin.id, String(form.get("note") || "").slice(0, 300), now, expires && !Number.isNaN(Date.parse(expires)) ? expires : null,
    );
    await welcomeEmail(locals.env, db, { user, isNew, appUrl: appBase(locals.env, request) });
    await audit(db, admin.id, "grant", user.id, productId);
    return redirect(flag(`/admin/members/${user.id}`, "ok", "granted"));
  }

  if (action === "revoke") {
    const id = String(form.get("entitlement") || "");
    const row = await db.first("SELECT * FROM entitlements WHERE id = ?", id);
    await db.run("UPDATE entitlements SET revoked_at = ? WHERE id = ?", now, id);
    await audit(db, admin.id, "revoke", id, "");
    return redirect(flag(row ? `/admin/members/${row.user_id}` : "/admin/members", "ok", "revoked"));
  }

  if (action === "reset-allowance") {
    const row = await db.first("SELECT * FROM entitlements WHERE id = ?", String(form.get("entitlement") || ""));
    if (!row) return redirect("/admin/members?error=missing");
    const count = await db.first("SELECT COUNT(*) AS n FROM test_attempts WHERE entitlement_id = ? AND status = 'completed'", row.id);
    const reset = adminResetAllowance(row, { completedCount: Number(count?.n || 0), now });
    await db.run(
      "UPDATE entitlements SET attempts_allowed = ?, retake_available_at = ? WHERE id = ?",
      reset.attemptsAllowed, reset.retakeAvailableAt, row.id,
    );
    await audit(db, admin.id, "reset-allowance", row.user_id, String(reset.attemptsAllowed));
    return redirect(flag(`/admin/members/${row.user_id}`, "ok", "reset"));
  }

  if (action === "resend") {
    const user = await db.first("SELECT * FROM users WHERE id = ?", String(form.get("user") || ""));
    if (!user) return redirect("/admin/members?error=missing");
    await welcomeEmail(locals.env, db, { user, isNew: !user.password_hash, appUrl: appBase(locals.env, request) });
    return redirect(flag(`/admin/members/${user.id}`, "ok", "welcome"));
  }

  if (action === "recheck" || action === "refund") {
    const purchase = await db.first("SELECT * FROM purchases WHERE id = ?", String(form.get("purchase") || ""));
    if (!purchase) return redirect("/admin/purchases?error=missing");
    if (action === "refund") {
      await db.run("UPDATE purchases SET status = 'refunded' WHERE id = ?", purchase.id);
      await audit(db, admin.id, "refund", purchase.id, "");
      return redirect("/admin/purchases?ok=refund");
    }
    const secret = locals.env.PAYSTACK_SECRET_KEY;
    if (!secret || purchase.paystack_reference?.startsWith("free_")) return redirect("/admin/purchases?error=pay");
    const verified = await verifyTransaction(fetch, { secret, reference: purchase.paystack_reference });
    if (!verified.ok) return redirect("/admin/purchases?error=pay");
    const match = paymentMatches(purchase, verified.data);
    if (!match.ok) {
      await db.run("UPDATE purchases SET problem = ? WHERE id = ?", match.reason, purchase.id);
      return redirect("/admin/purchases?error=pay");
    }
    const result = await applySuccessfulPayment(db, {
      reference: purchase.paystack_reference,
      amountCents: Number(verified.data.amount),
      currency: "ZAR",
      now,
      raw: verified.data,
    });
    if (result.ok && !result.duplicate) {
      const user = await db.first("SELECT * FROM users WHERE id = ?", result.user.id);
      await welcomeEmail(locals.env, db, { user, isNew: result.isNew, appUrl: appBase(locals.env, request) });
    }
    return redirect("/admin/purchases?ok=checked");
  }

  if (action === "create-code" || action === "bulk-codes" || action === "deactivate-code") {
    if (action === "deactivate-code") {
      await db.run("UPDATE codes SET status = 'inactive' WHERE id = ? AND kind NOT LIKE 'reward_%'", String(form.get("code_id") || ""));
      await audit(db, admin.id, "deactivate-code", String(form.get("code_id") || ""), "");
      return redirect("/admin/codes?ok=saved");
    }
    const kind = String(form.get("kind") || "percent");
    if (!["percent", "fixed", "free", "group"].includes(kind)) return redirect("/admin/codes?error=missing");
    const amountType = String(form.get("amount_type") || (kind === "percent" ? "percent" : "rand"));
    const percent = amountType === "percent" ? Math.min(100, Math.max(0, Math.round(Number(form.get("amount"))))) : null;
    const cents = amountType === "rand" ? randsToCents(form.get("amount")) : null;
    const usesRaw = String(form.get("max_uses") || "").trim();
    const maxUses = usesRaw === "" ? null : Math.max(1, Math.round(Number(usesRaw)));
    const expiryRaw = String(form.get("expires") || "");
    const expires = expiryRaw ? new Date(`${expiryRaw}T21:59:59.000Z`).toISOString() : null;
    const productId = String(form.get("product") || "") || null;
    const notes = String(form.get("notes") || "").slice(0, 300);
    const count = action === "bulk-codes" ? Math.min(100, Math.max(1, Math.round(Number(form.get("count") || 1)))) : 1;
    const batch = action === "bulk-codes" ? crypto.randomUUID() : null;
    for (let n = 0; n < count; n++) {
      let text = action === "create-code" ? String(form.get("code") || "").trim().toUpperCase() : "";
      if (!text) text = generateCode("SN");
      if (!isWellFormedCode(text)) return redirect("/admin/codes?error=missing");
      const clash = await db.first("SELECT id FROM codes WHERE code = ?", text);
      if (clash) return redirect("/admin/codes?error=duplicate");
      await db.run(
        `INSERT INTO codes
          (id, code, kind, value_percent, value_zar_cents, product_id, max_uses, uses_count, expires_at, status, created_by, notes, batch_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'active', ?, ?, ?, ?)`,
        crypto.randomUUID(), text, kind, kind === "free" ? null : percent, kind === "free" ? null : cents,
        productId, maxUses, expires, admin.id, notes, batch, now,
      );
    }
    await audit(db, admin.id, action, batch || "one", String(count));
    return redirect(batch ? `/admin/codes?batch=${batch}&ok=bulk` : "/admin/codes?ok=coded");
  }

  if (action === "save-reward") {
    const key = form.get("reward_key") === "gift_r50" ? "gift_r50" : "share_r40";
    const cents = randsToCents(form.get("amount"));
    if (cents == null) return redirect("/admin/rewards?error=missing");
    const enabled = form.get("enabled") === "on" ? 1 : 0;
    const slots = key === "gift_r50" ? Math.min(20, Math.max(1, Math.round(Number(form.get("slots") || 5)))) : 1;
    const days = Math.min(365, Math.max(1, Math.round(Number(form.get("days") || 30))));
    await db.run(
      "UPDATE reward_rules SET enabled = ?, discount_value = ?, gift_slots = ?, validity_days = ?, updated_at = ?, updated_by = ? WHERE reward_key = ?",
      enabled, cents, slots, days, now, admin.id, key,
    );
    await audit(db, admin.id, "save-reward", key, String(cents));
    return redirect("/admin/rewards?ok=saved");
  }

  if (action === "upload") {
    if (!locals.env.FILES) return redirect("/admin/files?error=r2");
    const file = form.get("file");
    if (!(file instanceof File) || file.size <= 0 || file.size > 20 * 1024 * 1024) return redirect("/admin/files?error=file");
    const name = file.name || "upload";
    const ext = name.split(".").pop()?.toLowerCase() || "";
    if (!["png", "jpg", "jpeg", "webp", "gif", "pdf", "epub", "zip"].includes(ext)) return redirect("/admin/files?error=file");
    const visibility = form.get("visibility") === "public" ? "public" : "private";
    const id = crypto.randomUUID();
    const key = `${visibility}/${id}/${name.replace(/[^\w.\-]+/g, "_").slice(0, 80)}`;
    await locals.env.FILES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type || "application/octet-stream" } });
    await db.run(
      "INSERT INTO files (id, r2_key, filename, mime, bytes, visibility, ready, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
      id, key, name.slice(0, 120), file.type || "application/octet-stream", file.size, visibility, now,
    );
    await audit(db, admin.id, "upload", id, name);
    return redirect("/admin/files?ok=upload");
  }

  return redirect("/admin?error=missing");
}
