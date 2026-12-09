export async function journeyProduct(db) {
  return db.first("SELECT * FROM products WHERE slug = 'soul-nine-journey'");
}

export async function productBySlug(db, slug) {
  return db.first("SELECT * FROM products WHERE slug = ?", slug);
}

export async function activeEntitlement(db, userId, productId, now) {
  return db.first(
    `SELECT * FROM entitlements
     WHERE user_id = ? AND product_id = ? AND revoked_at IS NULL
       AND (expires_at IS NULL OR expires_at > ?)
     ORDER BY granted_at DESC LIMIT 1`,
    userId, productId, now,
  );
}

export async function ownsTest(db, userId, now) {
  return db.first(
    `SELECT e.* FROM entitlements e
     JOIN product_items i ON i.product_id = e.product_id AND i.item_type = 'test'
     WHERE e.user_id = ? AND e.revoked_at IS NULL
       AND (e.expires_at IS NULL OR e.expires_at > ?)
     ORDER BY e.granted_at DESC LIMIT 1`,
    userId, now,
  );
}

export async function ownsCourse(db, userId, courseId, now) {
  return db.first(
    `SELECT e.id FROM entitlements e
     JOIN product_items i ON i.product_id = e.product_id AND i.item_type = 'course' AND i.item_id = ?
     WHERE e.user_id = ? AND e.revoked_at IS NULL
       AND (e.expires_at IS NULL OR e.expires_at > ?)
     LIMIT 1`,
    courseId, userId, now,
  );
}

export async function ownedCourses(db, userId, now) {
  return db.all(
    `SELECT DISTINCT c.* FROM courses c
     JOIN product_items i ON i.item_id = c.id AND i.item_type = 'course'
     JOIN entitlements e ON e.product_id = i.product_id
     WHERE e.user_id = ? AND e.revoked_at IS NULL
       AND (e.expires_at IS NULL OR e.expires_at > ?)
       AND c.status = 'published'
     ORDER BY c.title`,
    userId, now,
  );
}

export async function linkCards(db, userId, now) {
  return db.all(
    `SELECT DISTINCT i.id, i.link_url, i.link_label, i.position FROM product_items i
     JOIN entitlements e ON e.product_id = i.product_id
     WHERE e.user_id = ? AND e.revoked_at IS NULL
       AND (e.expires_at IS NULL OR e.expires_at > ?)
       AND i.item_type = 'link'
     ORDER BY i.position`,
    userId, now,
  );
}

export function youtubeId(input) {
  const raw = String(input || "").trim();
  if (/^[A-Za-z0-9_-]{6,20}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "");
    let id = "";
    if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = url.searchParams.get("v") || url.pathname.split("/").filter(Boolean).pop() || "";
    }
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

export function parseData(raw) {
  try {
    const data = JSON.parse(raw || "{}");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export async function audit(db, adminId, action, target, detail) {
  await db.run(
    "INSERT INTO audit_log (id, admin_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?, ?)",
    crypto.randomUUID(), adminId || null, action, target || null, detail || null, new Date().toISOString(),
  );
}
