import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { applySuccessfulPayment } from "../src/lib/fulfill.js";

function openDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  db.exec(`INSERT INTO products (id, slug, name, summary, kind, price_zar_cents, usd_label, status, created_at)
    VALUES ('prod_journey', 'soul-nine-journey', 'Journey', '', 'bundle', 19900, 'about $12', 'live', '2026-12-01T00:00:00.000Z')`);
  return {
    async first(sql, ...params) {
      return db.prepare(sql).get(...params) ?? null;
    },
    async all(sql, ...params) {
      return db.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      return db.prepare(sql).run(...params);
    },
    raw: db,
  };
}

function insertCode(db, row) {
  db.raw.prepare(`INSERT INTO codes
    (id, code, kind, value_zar_cents, value_percent, product_id, max_uses, uses_count, expires_at, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'prod_journey', ?, 0, ?, 'active', '2026-12-01T00:00:00.000Z')`).run(
    row.id, row.code, row.kind, row.cents ?? null, row.percent ?? null, row.max, row.expires ?? null,
  );
}

function insertPurchase(db, row) {
  db.raw.prepare(`INSERT INTO purchases
    (id, email, product_id, paystack_reference, list_price_zar_cents, discount_zar_cents, amount_zar_cents, currency, status, code_ids, discount_detail, created_at)
    VALUES (?, ?, 'prod_journey', ?, 19900, ?, ?, 'ZAR', 'pending', ?, ?, '2026-12-09T12:00:00.000Z')`).run(
    row.id, row.email, row.ref, row.discount, row.amount, JSON.stringify(row.codes), JSON.stringify(row.detail),
  );
}

test("a paid webhook grants access once and a repeat is ignored", async () => {
  const db = openDb();
  insertCode(db, { id: "share", code: "SHARE", kind: "reward_share", cents: 4000, max: 1 });
  insertCode(db, { id: "gift", code: "GIFT", kind: "reward_gift", cents: 5000, max: 1 });
  insertPurchase(db, {
    id: "p1", email: "a@example.com", ref: "ref_1", discount: 9000, amount: 10900,
    codes: ["share", "gift"],
    detail: [{ id: "share", discountCents: 4000 }, { id: "gift", discountCents: 5000 }],
  });
  const now = "2026-12-09T12:00:00.000Z";
  const first = await applySuccessfulPayment(db, { reference: "ref_1", amountCents: 10900, currency: "ZAR", now });
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.user.email, "a@example.com");
  assert.equal(first.entitlement.attempts_allowed, 2);
  const second = await applySuccessfulPayment(db, { reference: "ref_1", amountCents: 10900, currency: "ZAR", now });
  assert.equal(second.duplicate, true);
  const share = db.raw.prepare("SELECT uses_count, status FROM codes WHERE id = 'share'").get();
  assert.equal(share.uses_count, 1);
  assert.equal(share.status, "used");
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM entitlements").get().n, 1);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM redemptions").get().n, 2);
});

test("a wrong amount does not grant access or spend the code", async () => {
  const db = openDb();
  insertCode(db, { id: "share", code: "SHARE", kind: "reward_share", cents: 4000, max: 1 });
  insertPurchase(db, {
    id: "p1", email: "a@example.com", ref: "ref_1", discount: 4000, amount: 15900,
    codes: ["share"], detail: [{ id: "share", discountCents: 4000 }],
  });
  const result = await applySuccessfulPayment(db, {
    reference: "ref_1", amountCents: 10900, currency: "ZAR", now: "2026-12-09T12:00:00.000Z",
  });
  assert.equal(result.reason, "amount");
  assert.equal(db.raw.prepare("SELECT status FROM purchases WHERE id = 'p1'").get().status, "pending");
  assert.equal(db.raw.prepare("SELECT uses_count FROM codes WHERE id = 'share'").get().uses_count, 0);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM entitlements").get().n, 0);
});

test("a single-use code cannot be spent twice, and a free second try does not grant access", async () => {
  const db = openDb();
  insertCode(db, { id: "free", code: "FREE", kind: "free", cents: null, max: 1 });
  const detail = [{ id: "free", discountCents: 19900 }];
  insertPurchase(db, { id: "p1", email: "a@example.com", ref: "free_1", discount: 19900, amount: 0, codes: ["free"], detail });
  insertPurchase(db, { id: "p2", email: "b@example.com", ref: "free_2", discount: 19900, amount: 0, codes: ["free"], detail });
  const now = "2026-12-09T12:00:00.000Z";
  const first = await applySuccessfulPayment(db, { reference: "free_1", amountCents: 0, currency: "ZAR", now, requireAllCodes: true });
  assert.equal(first.ok, true);
  const second = await applySuccessfulPayment(db, { reference: "free_2", amountCents: 0, currency: "ZAR", now, requireAllCodes: true });
  assert.equal(second.ok, false);
  assert.equal(second.reason, "code");
  assert.equal(db.raw.prepare("SELECT uses_count, status FROM codes WHERE id = 'free'").get().uses_count, 1);
  assert.equal(db.raw.prepare("SELECT status FROM purchases WHERE id = 'p2'").get().status, "failed");
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM entitlements").get().n, 1);
});

test("a group code stops at its max uses when several people pay", async () => {
  const db = openDb();
  insertCode(db, { id: "group", code: "GROUP", kind: "group", percent: 20, max: 2 });
  const now = "2026-12-09T12:00:00.000Z";
  for (const n of [1, 2, 3]) {
    insertPurchase(db, {
      id: `p${n}`, email: `p${n}@example.com`, ref: `ref_${n}`, discount: 3980, amount: 15920,
      codes: ["group"], detail: [{ id: "group", discountCents: 3980 }],
    });
    await applySuccessfulPayment(db, { reference: `ref_${n}`, amountCents: 15920, currency: "ZAR", now });
  }
  const code = db.raw.prepare("SELECT uses_count, status FROM codes WHERE id = 'group'").get();
  assert.equal(code.uses_count, 2);
  assert.equal(code.status, "used");
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM redemptions").get().n, 2);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM entitlements").get().n, 3);
});

test("an expired code is not counted when the free path requires it", async () => {
  const db = openDb();
  insertCode(db, { id: "share", code: "OLD", kind: "reward_share", cents: 4000, max: 1, expires: "2020-01-01T00:00:00.000Z" });
  insertPurchase(db, {
    id: "p1", email: "a@example.com", ref: "free_1", discount: 4000, amount: 15900,
    codes: ["share"], detail: [{ id: "share", discountCents: 4000 }],
  });
  const result = await applySuccessfulPayment(db, {
    reference: "free_1", amountCents: 15900, currency: "ZAR", now: "2026-12-09T12:00:00.000Z", requireAllCodes: true,
  });
  assert.equal(result.reason, "code");
  assert.equal(db.raw.prepare("SELECT uses_count FROM codes WHERE id = 'share'").get().uses_count, 0);
});
