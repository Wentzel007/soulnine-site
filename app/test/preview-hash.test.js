import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, passwordIterations, PREVIEW_ITERATIONS, PRODUCTION_ITERATIONS, verifyPassword } from "../src/server/auth.js";

test("production hashing stays at 210000 unless PREVIEW is exactly 1", () => {
  assert.equal(passwordIterations({}), PRODUCTION_ITERATIONS);
  assert.equal(passwordIterations({ PREVIEW: "" }), PRODUCTION_ITERATIONS);
  assert.equal(passwordIterations({ PREVIEW: "0" }), PRODUCTION_ITERATIONS);
  assert.equal(passwordIterations({ ALLOW_SIMULATED_PAYMENTS: "1" }), PRODUCTION_ITERATIONS);
  assert.equal(passwordIterations({ PREVIEW: "1" }), PREVIEW_ITERATIONS);
  assert.equal(PRODUCTION_ITERATIONS, 210000);
  assert.equal(PREVIEW_ITERATIONS, 5000);
});

test("a preview hash records the lighter count and still checks", async () => {
  const stored = await hashPassword("soulnine-preview", PREVIEW_ITERATIONS);
  assert.ok(stored.startsWith("pbkdf2$5000$"));
  assert.equal(await verifyPassword("soulnine-preview", stored), true);
  assert.equal(await verifyPassword("wrong-password", stored), false);
});
