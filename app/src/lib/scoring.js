// Server-side scoring for the paid test. The browser only ever sees one
// statement at a time. It does not receive which light a statement belongs to.
import { ITEMS, TIEBREAKERS } from "../data/items.js";
import { NEIGHBOURS } from "../data/types.js";

export const TEST_VERSION = "2026-12-draft-1";
export const TIE_BONUS = 3;
export const CLOSE_MARGIN = 2;

export function emptyScores() {
  const scores = {};
  for (let t = 1; t <= 9; t++) scores[t] = 0;
  return scores;
}

export function scoreAnswers(answers, items = ITEMS) {
  const scores = emptyScores();
  for (const item of items) {
    const value = Number(answers?.[item.id]);
    if (value >= 1 && value <= 5) scores[item.type] += value;
  }
  return scores;
}

export function rank(scores) {
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort((a, b) => scores[b] - scores[a] || a - b);
  return {
    order,
    core: order[0],
    second: order[1],
    margin: scores[order[0]] - scores[order[1]],
  };
}

export function clarityOf(margin) {
  if (margin >= 6) return "clear";
  if (margin >= 3) return "leaning";
  return "close";
}

export function needsTiebreak(scores) {
  const ranked = rank(scores);
  const [a, b] = NEIGHBOURS[ranked.core];
  return ranked.margin <= CLOSE_MARGIN || scores[a] === scores[b];
}

function pairTypes(tb) {
  return [tb.a.type, tb.b.type].sort((a, b) => a - b);
}

export function nextTiebreaker(scores, usedIds, bank = TIEBREAKERS) {
  const used = new Set(usedIds || []);
  const ranked = rank(scores);
  const [w1, w2] = NEIGHBOURS[ranked.core];
  let want = null;
  if (ranked.margin <= CLOSE_MARGIN) want = [ranked.core, ranked.second].sort((a, b) => a - b);
  else if (scores[w1] === scores[w2]) want = [w1, w2].sort((a, b) => a - b);
  if (!want) return null;
  return bank.find((tb) => {
    if (used.has(tb.id)) return false;
    const types = pairTypes(tb);
    return types[0] === want[0] && types[1] === want[1];
  }) || null;
}

export function applyTie(scores, picks) {
  const next = { ...scores };
  for (const pick of picks || []) {
    const type = Number(pick.type);
    if (type >= 1 && type <= 9) next[type] += TIE_BONUS;
  }
  return next;
}

/** Stable result. Exact remaining ties pick the lower type number, never a random one. */
export function decide(scores) {
  const ranked = rank(scores);
  const [w1, w2] = NEIGHBOURS[ranked.core];
  const wingTied = scores[w1] === scores[w2];
  const wing = wingTied ? Math.min(w1, w2) : (scores[w1] > scores[w2] ? w1 : w2);
  return {
    ...ranked,
    wing,
    wingTied,
    clarity: clarityOf(ranked.margin),
    scores: { ...scores },
  };
}

export function finalise(rawScores, picks) {
  const finalScores = applyTie(rawScores, picks);
  const result = decide(finalScores);
  return { ...result, raw: { ...rawScores }, final: finalScores };
}
