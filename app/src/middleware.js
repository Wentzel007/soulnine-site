import { defineMiddleware } from "astro:middleware";
import { env } from "cloudflare:workers";
import { readSession } from "./server/auth.js";
import { fromD1 } from "./server/db.js";
import { ensureAdmin, ensureSchema } from "./server/migrate.js";

function memberPath(path) {
  return path === "/account" || path.startsWith("/account/") || path === "/me" || path.startsWith("/me/");
}

function guard(context) {
  const path = new URL(context.request.url).pathname;
  const session = context.locals.session;
  if (memberPath(path) && !session) {
    return context.redirect(`/login?next=${encodeURIComponent(path + new URL(context.request.url).search)}`);
  }
  if (path.startsWith("/admin")) {
    if (!session) return context.redirect(`/login?next=${encodeURIComponent(path)}`);
    if (session.user.role !== "admin") return new Response("Page not found", { status: 404 });
    if (path !== "/admin/verify" && !session.admin_verified_at) return context.redirect("/admin/verify");
  }
  return null;
}

function headers(response) {
  const next = new Response(response.body, response);
  next.headers.set("X-Content-Type-Options", "nosniff");
  next.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  next.headers.set("X-Frame-Options", "DENY");
  next.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  return next;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const db = fromD1(env.DB);
  context.locals.env = env;
  context.locals.db = db;
  try {
    await ensureSchema(env.DB, { applyIfMissing: import.meta.env.DEV });
  } catch (err) {
    if (err?.code === "DATABASE_NOT_READY") {
      return new Response("The database is not ready yet. Wait a minute and reload this page.", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    throw err;
  }
  await ensureAdmin(db, env);
  context.locals.session = await readSession(db, context.request);
  context.locals.user = context.locals.session?.user || null;
  const blocked = guard(context);
  if (blocked) return headers(blocked);
  return headers(await next());
});
