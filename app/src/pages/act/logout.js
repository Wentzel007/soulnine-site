import { clearCookie, destroySession, sameOrigin } from "../../server/auth.js";
import { redirect } from "../../server/http.js";

export const prerender = false;

export async function POST({ request, locals }) {
  if (!sameOrigin(request)) return redirect("/login?error=origin");
  await destroySession(locals.db, request);
  return redirect("/login?ok=out", clearCookie(request));
}
