import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentMatches, paystackSignature, verifyPaystackSignature } from "../src/lib/paystack.js";

const SECRET = "sk_test_example_secret";
const BODY = JSON.stringify({ event: "charge.success", data: { reference: "ref_1", amount: 10900, currency: "ZAR" } });

test("a webhook signature matches the raw body and rejects a tampered body", async () => {
  const signature = await paystackSignature(BODY, SECRET);
  assert.equal(await verifyPaystackSignature(BODY, signature, SECRET), true);
  assert.equal(await verifyPaystackSignature(BODY, signature.toUpperCase(), SECRET), true);
  assert.equal(await verifyPaystackSignature(BODY + " ", signature, SECRET), false);
  assert.equal(await verifyPaystackSignature(BODY, signature, "wrong"), false);
  assert.equal(await verifyPaystackSignature(BODY, "", SECRET), false);
  assert.equal(await verifyPaystackSignature(BODY, signature.slice(0, -1) + (signature.endsWith("a") ? "b" : "a"), SECRET), false);
});

test("a verified payment must match reference, cents and ZAR", () => {
  const purchase = { paystack_reference: "ref_1", amount_zar_cents: 10900, currency: "ZAR" };
  assert.equal(paymentMatches(purchase, { status: "success", reference: "ref_1", amount: 10900, currency: "ZAR" }).ok, true);
  assert.equal(paymentMatches(purchase, { status: "success", reference: "ref_1", amount: 19900, currency: "ZAR" }).reason, "amount");
  assert.equal(paymentMatches(purchase, { status: "success", reference: "other", amount: 10900, currency: "ZAR" }).reason, "reference");
  assert.equal(paymentMatches(purchase, { status: "failed", reference: "ref_1", amount: 10900, currency: "ZAR" }).reason, "status");
  assert.equal(paymentMatches(purchase, { status: "success", reference: "ref_1", amount: 10900, currency: "USD" }).reason, "currency");
});
