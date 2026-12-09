import { ITEMS, TIEBREAKERS } from "../data/items.js";
import { finalise, needsTiebreak, nextTiebreaker, scoreAnswers, TEST_VERSION } from "../lib/scoring.js";
import { onFirstCompletion, retakeDecision } from "../lib/retake.js";
import { ownsTest } from "./access.js";

export async function loadTestState(db, userId, now) {
  const entitlement = await ownsTest(db, userId, now);
  if (!entitlement) return { entitlement: null, decision: { action: "none" } };
  const inProgress = await db.first(
    `SELECT * FROM test_attempts
     WHERE entitlement_id = ? AND status = 'in_progress'
     ORDER BY started_at DESC LIMIT 1`,
    entitlement.id,
  );
  const countRow = await db.first(
    "SELECT COUNT(*) AS n FROM test_attempts WHERE entitlement_id = ? AND status = 'completed'",
    entitlement.id,
  );
  const completedCount = Number(countRow?.n || 0);
  const decision = retakeDecision(
    {
      attemptsAllowed: entitlement.attempts_allowed,
      retakeAvailableAt: entitlement.retake_available_at,
    },
    { completedCount, hasInProgress: Boolean(inProgress), now },
  );
  return { entitlement, inProgress, completedCount, decision };
}

export function readAnswers(attempt) {
  try { return JSON.parse(attempt?.answers || "{}"); } catch { return {}; }
}

export function readPicks(attempt) {
  try { return JSON.parse(attempt?.tiebreak_answers || "[]"); } catch { return []; }
}

export function questionIndex(answers, requested) {
  const answered = ITEMS.filter((item) => Number(answers[item.id]) >= 1).length;
  const fallback = Math.min(answered, ITEMS.length - 1);
  if (requested == null || requested === "") return fallback;
  const index = Number(requested);
  if (!Number.isInteger(index) || index < 0 || index > answered || index >= ITEMS.length) return fallback;
  return index;
}

export async function beginAttempt(db, state, now) {
  if (state.decision.action !== "start" && state.decision.action !== "retake") return null;
  const id = crypto.randomUUID();
  await db.run(
    `INSERT INTO test_attempts
      (id, user_id, entitlement_id, attempt_no, kind, test_version, status, answers, tiebreak_answers, started_at)
     VALUES (?, ?, ?, ?, ?, ?, 'in_progress', '{}', '[]', ?)`,
    id,
    state.entitlement.user_id,
    state.entitlement.id,
    state.completedCount + 1,
    state.decision.kind,
    TEST_VERSION,
    now,
  );
  return id;
}

export async function saveAnswer(db, attempt, itemId, value) {
  const item = ITEMS.find((row) => row.id === itemId);
  const score = Number(value);
  if (!item || score < 1 || score > 5) return readAnswers(attempt);
  const answers = readAnswers(attempt);
  answers[item.id] = score;
  await db.run("UPDATE test_attempts SET answers = ? WHERE id = ?", JSON.stringify(answers), attempt.id);
  return answers;
}

export async function savePick(db, attempt, pairId, choice) {
  const pair = TIEBREAKERS.find((row) => row.id === pairId);
  if (!pair || (choice !== "a" && choice !== "b")) return readPicks(attempt);
  const picks = readPicks(attempt);
  if (picks.some((pick) => pick.id === pairId)) return picks;
  const live = finalise(scoreAnswers(readAnswers(attempt)), picks);
  const next = nextTiebreaker(live.final, picks.map((pick) => pick.id));
  if (!next || next.id !== pair.id) return picks;
  picks.push({ id: pair.id, choice, type: choice === "a" ? pair.a.type : pair.b.type });
  await db.run("UPDATE test_attempts SET tiebreak_answers = ? WHERE id = ?", JSON.stringify(picks), attempt.id);
  return picks;
}

export async function completeAttempt(db, attempt, entitlement, now) {
  if (!attempt || attempt.status !== "in_progress") return null;
  const answers = readAnswers(attempt);
  const picks = readPicks(attempt);
  const result = finalise(scoreAnswers(answers), picks);
  const resultId = crypto.randomUUID();
  await db.run(
    `INSERT INTO test_results
      (id, attempt_id, user_id, core_type, wing, scores, clarity, tiebreak, test_version, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    resultId,
    attempt.id,
    attempt.user_id,
    result.core,
    result.wing,
    JSON.stringify({ raw: result.raw, final: result.final }),
    result.clarity,
    JSON.stringify(picks),
    TEST_VERSION,
    now,
  );
  await db.run(
    "UPDATE test_attempts SET status = 'completed', completed_at = ? WHERE id = ? AND status = 'in_progress'",
    now,
    attempt.id,
  );
  if (!entitlement.first_completed_at) {
    const stamp = onFirstCompletion(now, 30);
    await db.run(
      "UPDATE entitlements SET first_completed_at = ?, retake_available_at = ? WHERE id = ? AND first_completed_at IS NULL",
      stamp.firstCompletedAt,
      stamp.retakeAvailableAt,
      entitlement.id,
    );
  }
  return resultId;
}

export function tieState(attempt) {
  const answers = readAnswers(attempt);
  const done = ITEMS.every((item) => Number(answers[item.id]) >= 1);
  if (!done) return { mode: "items", answers };
  const picks = readPicks(attempt);
  const live = finalise(scoreAnswers(answers), picks);
  if (needsTiebreak(live.final)) {
    const pair = nextTiebreaker(live.final, picks.map((pick) => pick.id));
    if (pair) return { mode: "tie", answers, picks, pair };
  }
  return { mode: "ready", answers, picks };
}
