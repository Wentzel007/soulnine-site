import assert from "node:assert/strict";
import { test } from "node:test";
import { quote, validateCode, REWARD_STACK_CAP_CENTS } from "../src/lib/pricing.js";

const NOW = "2026-12-09T12:00:00.000Z";
const LIST = 19900;
const PRODUCT = "prod_journey";

function code(overrides) {
  return {
    id: "c1",
    code: "SN-ABCD-EFGH",
    kind: "reward_share",
    value_percent: null,
    value_zar_cents: 4000,
    product_id: PRODUCT,
    max_uses: 1,
    uses_count: 0,
    expires_at: "2027-01-08T12:00:00.000Z",
    status: "active",
    ...overrides,
  };
}

const ctx = { productId: PRODUCT, now: NOW };

test("no codes leaves the full price", () => {
  const q = quote(LIST, [], ctx);
  assert.equal(q.ok, true);
  assert.equal(q.chargeCents, 19900);
  assert.equal(q.discountCents, 0);
  assert.equal(q.skipPaystack, false);
});

test("R40 share plus R50 gift charges R109", () => {
  const share = code({ id: "s", code: "SHARE", kind: "reward_share", value_zar_cents: 4000 });
  const gift = code({ id: "g", code: "GIFT", kind: "reward_gift", value_zar_cents: 5000 });
  const q = quote(LIST, [share, gift], ctx);
  assert.equal(q.ok, true);
  assert.equal(q.discountCents, 9000);
  assert.equal(q.chargeCents, 10900);
  assert.equal(REWARD_STACK_CAP_CENTS, 9000);
});

test("reward stack never exceeds R90 even if the stored amounts are higher", () => {
  const share = code({ id: "s", code: "SHARE", value_zar_cents: 6000 });
  const gift = code({ id: "g", code: "GIFT", kind: "reward_gift", value_zar_cents: 6000 });
  const q = quote(LIST, [gift, share], ctx);
  assert.equal(q.ok, true);
  assert.equal(q.discountCents, 9000);
  assert.equal(q.chargeCents, 10900);
});

test("two gift codes are refused", () => {
  const a = code({ id: "a", code: "A", kind: "reward_gift" });
  const b = code({ id: "b", code: "B", kind: "reward_gift" });
  assert.equal(quote(LIST, [a, b], ctx).reason, "stack");
});

test("two share codes are refused", () => {
  const a = code({ id: "a", code: "A" });
  const b = code({ id: "b", code: "B" });
  assert.equal(quote(LIST, [a, b], ctx).reason, "stack");
});

test("an admin code does not stack with a reward code", () => {
  const admin = code({ id: "a", code: "PILOT", kind: "percent", value_percent: 20, value_zar_cents: null, max_uses: 10 });
  const gift = code({ id: "g", code: "GIFT", kind: "reward_gift", value_zar_cents: 5000 });
  assert.equal(quote(LIST, [admin, gift], ctx).reason, "stack");
});

test("two admin codes do not stack", () => {
  const a = code({ id: "a", code: "A", kind: "fixed", value_zar_cents: 5000, value_percent: null });
  const b = code({ id: "b", code: "B", kind: "percent", value_percent: 10, value_zar_cents: null });
  assert.equal(quote(LIST, [a, b], ctx).reason, "stack");
});

test("the same code typed twice is refused", () => {
  const share = code({ id: "s", code: "SHARE" });
  assert.equal(quote(LIST, [share, share], ctx).reason, "duplicate");
});

test("a percent admin code is worked out on the server", () => {
  const admin = code({ id: "a", code: "SAVE20", kind: "percent", value_percent: 20, value_zar_cents: null, max_uses: null, expires_at: null });
  const q = quote(LIST, [admin], ctx);
  assert.equal(q.ok, true);
  assert.equal(q.discountCents, 3980);
  assert.equal(q.chargeCents, 15920);
});

test("a fixed discount never goes below zero", () => {
  const admin = code({ id: "a", code: "BIG", kind: "fixed", value_zar_cents: 50000, value_percent: null });
  const q = quote(LIST, [admin], ctx);
  assert.equal(q.chargeCents, 0);
  assert.equal(q.skipPaystack, true);
});

test("a free-access code skips payment", () => {
  const admin = code({ id: "a", code: "FREE", kind: "free", value_zar_cents: null, value_percent: null, max_uses: 3 });
  const q = quote(LIST, [admin], ctx);
  assert.equal(q.chargeCents, 0);
  assert.equal(q.skipPaystack, true);
});

test("a group code uses its percent and still stands alone", () => {
  const group = code({ id: "a", code: "GROUP", kind: "group", value_percent: 50, value_zar_cents: null, max_uses: 20 });
  const q = quote(LIST, [group], ctx);
  assert.equal(q.discountCents, 9950);
  assert.equal(q.chargeCents, 9950);
});

test("expired, used, inactive, wrong product, and exhausted codes are refused", () => {
  assert.equal(validateCode(code({ expires_at: "2020-01-01T00:00:00.000Z" }), ctx).reason, "expired");
  assert.equal(validateCode(code({ status: "used" }), ctx).reason, "used");
  assert.equal(validateCode(code({ status: "inactive" }), ctx).reason, "inactive");
  assert.equal(validateCode(code({ product_id: "other" }), ctx).reason, "product");
  assert.equal(validateCode(code({ max_uses: 1, uses_count: 1, status: "active" }), ctx).reason, "used");
  assert.equal(validateCode(code({ product_id: null, expires_at: null, max_uses: null }), ctx).ok, true);
});

test("a code that is active in the row but past its date is expired", () => {
  const share = code({ expires_at: NOW });
  assert.equal(quote(LIST, [share], ctx).reason, "expired");
});
