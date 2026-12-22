import assert from "node:assert/strict";
import { test } from "node:test";
import { ITEMS, TIEBREAKERS } from "../src/data/items.js";
import { decide, finalise, needsTiebreak, nextTiebreaker, scoreAnswers } from "../src/lib/scoring.js";

test("the draft bank has 8 statements for each of the 9 lights and a pair for every match", () => {
  assert.equal(ITEMS.length, 72);
  for (let type = 1; type <= 9; type++) {
    assert.equal(ITEMS.filter((item) => item.type === type).length, 8);
  }
  const pairs = new Set(TIEBREAKERS.map((tb) => [tb.a.type, tb.b.type].sort().join("-")));
  assert.equal(pairs.size, 36);
  assert.equal(new Set(TIEBREAKERS.map((tb) => tb.id)).size, 36);
});

test("strong type 6 answers with a stronger type 5 wing resolve without a random tie", () => {
  const answers = {};
  for (const item of ITEMS) {
    if (item.type === 6) answers[item.id] = 5;
    else if (item.type === 5) answers[item.id] = 3;
    else answers[item.id] = 2;
  }
  const scores = scoreAnswers(answers);
  assert.equal(scores[6], 40);
  assert.equal(scores[5], 24);
  assert.equal(needsTiebreak(scores), false);
  const result = decide(scores);
  assert.equal(result.core, 6);
  assert.equal(result.wing, 5);
  assert.equal(result.clarity, "clear");
});

test("a tied top two lights pick a tie-breaker and the choice moves the result", () => {
  const answers = {};
  for (const item of ITEMS) answers[item.id] = item.type === 2 || item.type === 9 ? 5 : 1;
  const scores = scoreAnswers(answers);
  assert.equal(scores[2], scores[9]);
  assert.equal(needsTiebreak(scores), true);
  const pair = nextTiebreaker(scores, []);
  assert.ok(pair);
  assert.deepEqual([pair.a.type, pair.b.type].sort(), [2, 9]);
  const chosen = finalise(scores, [{ id: pair.id, type: 2 }]);
  assert.equal(chosen.core, 2);
  const other = finalise(scores, [{ id: pair.id, type: 9 }]);
  assert.equal(other.core, 9);
});

test("equal wings ask for a wing pair and an unresolved tie stays stable", () => {
  const scores = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 10, 6: 30, 7: 10, 8: 0, 9: 0 };
  assert.equal(needsTiebreak(scores), true);
  const pair = nextTiebreaker(scores, []);
  assert.deepEqual([pair.a.type, pair.b.type].sort(), [5, 7]);
  const fallback = decide(scores);
  assert.equal(fallback.core, 6);
  assert.equal(fallback.wing, 5);
  const again = decide(scores);
  assert.equal(again.wing, fallback.wing);
});
