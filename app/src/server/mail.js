import { DISCLAIMER } from "../data/disclaimer.js";
import { zar, whenSA } from "../lib/format.js";
import { randomToken, sha256 } from "./auth.js";
import { appBase } from "./http.js";

export async function sendEmail(env, db, { to, subject, text }) {
  const now = new Date().toISOString();
  const key = String(env.RESEND_API_KEY || "");
  const from = env.EMAIL_FROM || "Soul Nine <hello@soulnine.app>";
  let providerId = null;
  let error = null;
  const usable = key.startsWith("re_") && !key.includes("replace");
  if (usable) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, text }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) error = body.message || `Resend returned ${res.status}`;
      else providerId = body.id || "sent";
    } catch (err) {
      error = err instanceof Error ? err.message : "Email failed";
    }
  } else {
    error = "not-sent";
  }
  await db.run(
    `INSERT INTO email_log (id, to_email, subject, body, created_at, provider_id, error)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(), to, subject, text, now, providerId, error,
  );
  return { sent: Boolean(providerId), logged: true };
}

export async function issueToken(db, userId, purpose, hours) {
  const token = randomToken();
  const now = new Date();
  const expires = new Date(now.getTime() + hours * 3600 * 1000).toISOString();
  await db.run(
    `INSERT INTO email_tokens (id, token_hash, user_id, purpose, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    crypto.randomUUID(), await sha256(token), userId, purpose, expires, now.toISOString(),
  );
  return token;
}

export async function welcomeEmail(env, db, { user, isNew, appUrl }) {
  const base = String(appUrl || env.APP_URL || "").replace(/\/$/, "");
  let text;
  if (isNew || !user.password_hash) {
    const fresh = await db.first("SELECT password_hash FROM users WHERE id = ?", user.id);
    if (!fresh?.password_hash) {
      const token = await issueToken(db, user.id, "set_password", 24 * 7);
      text = [
        "Your Soul Nine Journey is ready.",
        "",
        "The in-depth test, your report, the films and the books are waiting. Films and books appear as they are added.",
        "",
        "Set your password with this link. It works for 7 days:",
        `${base}/reset?token=${token}`,
        "",
        DISCLAIMER,
      ].join("\n");
    } else {
      text = signInText(base);
    }
  } else {
    text = signInText(base);
  }
  await sendEmail(env, db, { to: user.email, subject: "Your Soul Nine Journey", text });
}

function signInText(base) {
  return [
    "Your Soul Nine Journey is ready.",
    "",
    "Sign in to continue:",
    `${base}/login`,
    "",
    DISCLAIMER,
  ].join("\n");
}

export async function resetEmail(env, db, user, request) {
  const token = await issueToken(db, user.id, "reset", 1);
  const base = appBase(env, request);
  await sendEmail(env, db, {
    to: user.email,
    subject: "Reset your Soul Nine password",
    text: `Set a new password with this link. It works for one hour:\n\n${base}/reset?token=${token}\n\nIf you did not ask for this, you can ignore the email.\n`,
  });
}

export async function shareCodeEmail(env, db, { to, code, expires, amountCents, news, request }) {
  const base = appBase(env, request);
  const amount = zar(amountCents);
  await sendEmail(env, db, {
    to,
    subject: `${amount} off the Soul Nine test`,
    text: [
      `Thank you for sharing Soul Nine with your friends. Here is ${amount} off the full test.`,
      "",
      `Code: ${code}`,
      `Expires: ${whenSA(expires)} (South African time).`,
      "",
      `Use it here: ${base}/buy/soul-nine-journey`,
      "You can add one gift code as well. Together, reward codes take off at most R90.",
      "",
      "We have this address so we can email your code.",
      news ? "You also asked to hear news from Soul Nine." : "You did not ask for news, so this address will not be used for that.",
      "",
      "An unused or expired code is lost.",
    ].join("\n"),
  });
}

export async function adminOtpEmail(env, db, { to, code }) {
  await sendEmail(env, db, {
    to,
    subject: "Your Soul Nine admin code",
    text: `Your admin sign-in code is ${code}. It works for 10 minutes.\n\nIf you did not try to sign in, you can ignore this email.\n`,
  });
}

export async function lookupToken(db, token, purpose, now) {
  if (!token) return null;
  return db.first(
    `SELECT t.*, u.email, u.deleted_at FROM email_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ? AND t.purpose = ? AND t.used_at IS NULL AND t.expires_at > ? AND u.deleted_at IS NULL`,
    await sha256(token),
    purpose,
    now,
  );
}
