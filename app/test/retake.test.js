import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, adminResetAllowance, onFirstCompletion, retakeDecision } from "../src/lib/retake.js";

const NOW = "2026-12-09T12:00:00.000Z";

test("a half-finished attempt is resumed and does not use an allowance", () => {
  const decision = retakeDecision(
    { attemptsAllowed: 2, retakeAvailableAt: null },
    { completedCount: 0, hasInProgress: true, now: NOW },
  );
  assert.equal(decision.action, "resume");
});

test("the first completed test opens a retake 30 days later", () => {
  const stamp = onFirstCompletion(NOW, 30);
  assert.equal(stamp.firstCompletedAt, NOW);
  assert.equal(stamp.retakeAvailableAt, addDays(NOW, 30));
  const waiting = retakeDecision(
    { attemptsAllowed: 2, retakeAvailableAt: stamp.retakeAvailableAt },
    { completedCount: 1, hasInProgress: false, now: NOW },
  );
  assert.equal(waiting.action, "wait");
  const later = addDays(NOW, 30);
  const ready = retakeDecision(
    { attemptsAllowed: 2, retakeAvailableAt: stamp.retakeAvailableAt },
    { completedCount: 1, hasInProgress: false, now: later },
  );
  assert.deepEqual(ready, { action: "retake", kind: "retake" });
});

test("only two completed tests are included until an admin resets the allowance", () => {
  const done = retakeDecision(
    { attemptsAllowed: 2, retakeAvailableAt: addDays(NOW, -1) },
    { completedCount: 2, hasInProgress: false, now: NOW },
  );
  assert.equal(done.action, "none");
  const reset = adminResetAllowance({ firstCompletedAt: addDays(NOW, -40) }, { completedCount: 2, now: NOW });
  assert.equal(reset.attemptsAllowed, 3);
  assert.equal(reset.retakeAvailableAt, NOW);
  const again = retakeDecision(
    { attemptsAllowed: reset.attemptsAllowed, retakeAvailableAt: reset.retakeAvailableAt },
    { completedCount: 2, hasInProgress: false, now: NOW },
  );
  assert.equal(again.action, "retake");
});

test("an in-progress retake is resumed even if the window would otherwise block a new start", () => {
  const decision = retakeDecision(
    { attemptsAllowed: 2, retakeAvailableAt: addDays(NOW, 10) },
    { completedCount: 1, hasInProgress: true, now: NOW },
  );
  assert.equal(decision.action, "resume");
});

test("a reset during the 30-day wait makes the retake available now", () => {
  const reset = adminResetAllowance({}, { completedCount: 1, now: NOW });
  const decision = retakeDecision(
    { attemptsAllowed: reset.attemptsAllowed, retakeAvailableAt: reset.retakeAvailableAt },
    { completedCount: 1, hasInProgress: false, now: NOW },
  );
  assert.equal(decision.action, "retake");
});
