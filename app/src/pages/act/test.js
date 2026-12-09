import { ITEMS } from "../../data/items.js";
import { csrfOk } from "../../server/auth.js";
import { nowIso, redirect } from "../../server/http.js";
import { beginAttempt, completeAttempt, loadTestState, saveAnswer, savePick, tieState } from "../../server/testflow.js";

export const prerender = false;

export async function POST({ request, locals }) {
  if (!locals.user) return redirect("/login?next=/me/test");
  const form = await request.formData();
  if (!csrfOk(request, locals.session, form)) return redirect("/me/test?error=csrf");
  const db = locals.db;
  const now = nowIso();
  const state = await loadTestState(db, locals.user.id, now);
  if (!state.entitlement) return redirect("/me?error=test");
  const action = String(form.get("action") || "answer");

  if (action === "begin") {
    const id = await beginAttempt(db, state, now);
    if (!id) return redirect(state.decision.action === "wait" ? "/me/test?error=wait" : "/me/test?error=test");
    return redirect("/me/test");
  }
  if (!state.inProgress) return redirect("/me/test?error=test");

  if (action === "back") {
    const index = Math.max(0, Number(form.get("i") || 0) - 1);
    return redirect(`/me/test?i=${index}`);
  }

  if (action === "answer") {
    await saveAnswer(db, state.inProgress, String(form.get("item") || ""), form.get("value"));
  } else if (action === "tie") {
    await savePick(db, state.inProgress, String(form.get("pair") || ""), String(form.get("choice") || ""));
  } else if (action !== "finish") {
    return redirect("/me/test");
  }

  const fresh = await db.first("SELECT * FROM test_attempts WHERE id = ?", state.inProgress.id);
  const view = tieState(fresh);
  if (view.mode === "items") {
    const answered = ITEMS.filter((item) => Number(view.answers[item.id]) >= 1).length;
    return redirect(`/me/test?i=${Math.min(answered, ITEMS.length - 1)}`);
  }
  if (view.mode === "tie") return redirect("/me/test");
  const resultId = await completeAttempt(db, fresh, state.entitlement, now);
  return redirect(resultId ? `/me/results/${resultId}` : "/me/results");
}
