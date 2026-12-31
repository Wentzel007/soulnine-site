export function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location });
  for (const cookie of [].concat(cookies).filter(Boolean)) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export async function turnstileOk(env, form, ip) {
  const secret = String(env.TURNSTILE_SECRET_KEY || "");
  if (!secret || secret.includes("replace")) return true;
  const token = String(form.get("cf-turnstile-response") || "");
  if (!token) return false;
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  if (ip && ip !== "local") body.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const json = await res.json().catch(() => ({}));
  return Boolean(json.success);
}

export function nowIso() {
  return new Date().toISOString();
}

export function devMail(env) {
  return String(env?.ALLOW_DEV_EMAIL_CODES || "") === "1";
}

/** Preview worker only. Never set this in the production wrangler.toml. */
export function isPreview(env) {
  return String(env?.PREVIEW || "") === "1";
}

export function showPreviewBanner(env) {
  return isPreview(env) || String(env?.ALLOW_SIMULATED_PAYMENTS || "") === "1" || devMail(env);
}

/** On the preview, links use the address open in the browser (the workers.dev host). */
export function appBase(env, request) {
  if (isPreview(env) && request) {
    try { return new URL(request.url).origin; } catch { /* use the configured address */ }
  }
  return String(env?.APP_URL || "").replace(/\/$/, "");
}

export function canSimulate(env) {
  const flag = String(env.ALLOW_SIMULATED_PAYMENTS || "") === "1";
  const key = String(env.PAYSTACK_SECRET_KEY || "");
  const placeholder = !key || key.includes("replace") || key.includes("placeholder");
  return flag && placeholder;
}
