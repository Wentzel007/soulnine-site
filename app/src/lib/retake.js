// One purchase: one test plus one free retake, 30 days after the first completed test.
// Only completed tests count. An in-progress attempt is resumed and does not use an allowance.

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(iso, days) {
  return new Date(Date.parse(iso) + days * DAY_MS).toISOString();
}

/**
 * @param {{ attemptsAllowed?: number, retakeAvailableAt?: string | null }} entitlement
 * @param {{ completedCount: number, hasInProgress: boolean, now: string }} state
 */
export function retakeDecision(entitlement, state) {
  if (state.hasInProgress) return { action: "resume" };
  const allowed = Number(entitlement?.attemptsAllowed ?? 2);
  const completed = Number(state.completedCount || 0);
  if (completed <= 0) return { action: "start", kind: "first" };
  if (completed >= allowed) return { action: "none", reason: "used" };
  const availableAt = entitlement?.retakeAvailableAt || null;
  if (availableAt && Date.parse(availableAt) > Date.parse(state.now)) {
    return { action: "wait", availableAt };
  }
  return { action: "retake", kind: "retake" };
}

/** Admin reset: one more completed-test slot, available immediately. */
export function adminResetAllowance(entitlement, { completedCount, now }) {
  const completed = Number(completedCount || 0);
  return {
    attemptsAllowed: completed + 1,
    retakeAvailableAt: now,
    firstCompletedAt: entitlement?.firstCompletedAt || null,
  };
}

export function onFirstCompletion(now, validityDays = 30) {
  return {
    firstCompletedAt: now,
    retakeAvailableAt: addDays(now, validityDays),
  };
}
