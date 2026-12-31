// Turn a pending purchase into access. Shared by the Paystack webhook,
// the free-code checkout, and the admin re-check. Email is sent by the caller.

export function changesOf(result) {
  if (!result) return 0;
  if (result.meta && typeof result.meta.changes === "number") return result.meta.changes;
  if (typeof result.changes === "number") return result.changes;
  return 0;
}

const INCREMENT = `UPDATE codes
  SET uses_count = uses_count + 1,
      status = CASE
        WHEN max_uses IS NOT NULL AND uses_count + 1 >= max_uses THEN 'used'
        ELSE status
      END
  WHERE id = ?
    AND status = 'active'
    AND (max_uses IS NULL OR uses_count < max_uses)
    AND (expires_at IS NULL OR expires_at > ?)`;

export async function claimCode(db, { codeId, purchaseId, userId, discountCents, now }) {
  const already = await db.first(
    "SELECT id FROM redemptions WHERE purchase_id = ? AND code_id = ?",
    purchaseId,
    codeId,
  );
  if (already) return { ok: true, already: true };
  const inc = await db.run(INCREMENT, codeId, now);
  if (changesOf(inc) !== 1) return { ok: false, reason: "unavailable" };
  await db.run(
    `INSERT INTO redemptions (id, code_id, purchase_id, user_id, discount_zar_cents, redeemed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(),
    codeId,
    purchaseId,
    userId || null,
    Math.max(0, Math.round(Number(discountCents) || 0)),
    now,
  );
  return { ok: true, already: false };
}

export async function releaseCode(db, { codeId, purchaseId }) {
  await db.run("DELETE FROM redemptions WHERE purchase_id = ? AND code_id = ?", purchaseId, codeId);
  await db.run(
    `UPDATE codes
     SET uses_count = CASE WHEN uses_count > 0 THEN uses_count - 1 ELSE 0 END,
         status = 'active'
     WHERE id = ?`,
    codeId,
  );
}

async function ensureUser(db, { email, userId, now }) {
  if (userId) {
    const linked = await db.first("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL", userId);
    if (linked) return { user: linked, isNew: false };
  }
  const existing = await db.first(
    "SELECT * FROM users WHERE email = ? AND deleted_at IS NULL",
    email,
  );
  if (existing) return { user: existing, isNew: false };
  const id = crypto.randomUUID();
  await db.run(
    "INSERT INTO users (id, email, role, created_at) VALUES (?, ?, 'member', ?)",
    id,
    email,
    now,
  );
  const user = await db.first("SELECT * FROM users WHERE id = ?", id);
  return { user, isNew: true };
}

/**
 * @param {object} db
 * @param {{ reference: string, amountCents: number, currency: string, now: string, raw?: unknown, requireAllCodes?: boolean }} input
 */
export async function applySuccessfulPayment(db, input) {
  const purchase = await db.first(
    "SELECT * FROM purchases WHERE paystack_reference = ?",
    input.reference,
  );
  if (!purchase) return { ok: false, reason: "unknown" };
  if (String(input.currency || "").toUpperCase() !== "ZAR" || purchase.currency !== "ZAR") {
    return { ok: false, reason: "currency" };
  }
  if (Number(purchase.amount_zar_cents) !== Number(input.amountCents)) {
    return { ok: false, reason: "amount" };
  }
  if (purchase.status === "paid") return { ok: true, duplicate: true, purchase };
  if (purchase.status === "refunded") return { ok: false, reason: "refunded" };
  if (purchase.status !== "pending") return { ok: false, reason: "status" };

  const codeIds = JSON.parse(purchase.code_ids || "[]");
  const detail = JSON.parse(purchase.discount_detail || "[]");
  const requireAll = Boolean(input.requireAllCodes) || Number(purchase.amount_zar_cents) === 0;

  const claimed = [];
  const missed = [];
  for (const codeId of codeIds) {
    const line = detail.find((d) => d.id === codeId);
    const claim = await claimCode(db, {
      codeId,
      purchaseId: purchase.id,
      userId: purchase.user_id,
      discountCents: line?.discountCents || 0,
      now: input.now,
    });
    if (!claim.ok) {
      missed.push(codeId);
      if (requireAll) break;
    } else {
      claimed.push(codeId);
    }
  }

  if (requireAll && (missed.length > 0 || (codeIds.length > 0 && claimed.length !== codeIds.length))) {
    for (const codeId of claimed) {
      const row = await db.first(
        "SELECT id FROM redemptions WHERE purchase_id = ? AND code_id = ?",
        purchase.id,
        codeId,
      );
      if (row) await releaseCode(db, { codeId, purchaseId: purchase.id });
    }
    await db.run(
      "UPDATE purchases SET status = 'failed', problem = ? WHERE id = ? AND status = 'pending'",
      `code_unavailable:${missed.join(",")}`,
      purchase.id,
    );
    return { ok: false, reason: "code", missed };
  }

  const marked = await db.run(
    "UPDATE purchases SET status = 'paid', paid_at = ?, raw_verify = ?, problem = ? WHERE id = ? AND status = 'pending'",
    input.now,
    input.raw ? JSON.stringify(input.raw) : null,
    missed.length ? `code_race:${missed.join(",")}` : null,
    purchase.id,
  );
  if (changesOf(marked) !== 1) {
    const again = await db.first("SELECT * FROM purchases WHERE id = ?", purchase.id);
    if (again?.status === "paid") return { ok: true, duplicate: true, purchase: again };
    return { ok: false, reason: "race" };
  }

  const { user, isNew } = await ensureUser(db, {
    email: purchase.email,
    userId: purchase.user_id,
    now: input.now,
  });
  await db.run("UPDATE purchases SET user_id = ? WHERE id = ?", user.id, purchase.id);
  if (user.id) {
    await db.run(
      "UPDATE redemptions SET user_id = ? WHERE purchase_id = ? AND user_id IS NULL",
      user.id,
      purchase.id,
    );
  }

  let entitlement = await db.first(
    `SELECT * FROM entitlements
     WHERE user_id = ? AND product_id = ? AND revoked_at IS NULL
       AND (expires_at IS NULL OR expires_at > ?)`,
    user.id,
    purchase.product_id,
    input.now,
  );
  if (!entitlement) {
    const entitlementId = crypto.randomUUID();
    await db.run(
      `INSERT INTO entitlements
        (id, user_id, product_id, source, purchase_id, granted_at, attempts_allowed)
       VALUES (?, ?, ?, 'purchase', ?, ?, 2)`,
      entitlementId,
      user.id,
      purchase.product_id,
      purchase.id,
      input.now,
    );
    entitlement = await db.first("SELECT * FROM entitlements WHERE id = ?", entitlementId);
  }

  return {
    ok: true,
    duplicate: false,
    purchaseId: purchase.id,
    user,
    isNew,
    entitlement,
    missed,
    claimed,
  };
}
