import { applySuccessfulPayment } from "../../../lib/fulfill.js";
import { paymentMatches, verifyPaystackSignature, verifyTransaction } from "../../../lib/paystack.js";
import { appBase, nowIso } from "../../../server/http.js";
import { welcomeEmail } from "../../../server/mail.js";

export const prerender = false;

export async function POST({ request, locals }) {
  const raw = await request.text();
  const secret = String(locals.env.PAYSTACK_SECRET_KEY || "");
  const signature = request.headers.get("x-paystack-signature") || "";
  if (!(await verifyPaystackSignature(raw, signature, secret))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let event;
  try { event = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  const db = locals.db;
  const now = nowIso();
  const reference = event?.data?.reference || event?.data?.transaction_reference || "";
  await db.run(
    "INSERT INTO webhook_events (id, event, reference, received_at, raw) VALUES (?, ?, ?, ?, ?)",
    crypto.randomUUID(), String(event?.event || ""), reference, now, raw,
  );

  if (event?.event === "charge.success" && reference) {
    const verified = await verifyTransaction(fetch, { secret, reference });
    if (!verified.ok) return new Response("Verify failed", { status: 500 });
    const purchase = await db.first("SELECT * FROM purchases WHERE paystack_reference = ?", reference);
    const match = paymentMatches(purchase, verified.data);
    if (!match.ok) {
      if (purchase) await db.run("UPDATE purchases SET problem = ? WHERE id = ? AND status = 'pending'", match.reason, purchase.id);
      return new Response("ok");
    }
    const result = await applySuccessfulPayment(db, {
      reference,
      amountCents: Number(verified.data.amount),
      currency: "ZAR",
      now,
      raw: verified.data,
      requireAllCodes: false,
    });
    if (result.ok && !result.duplicate) {
      const user = await db.first("SELECT * FROM users WHERE id = ?", result.user.id);
      await welcomeEmail(locals.env, db, { user, isNew: result.isNew, appUrl: appBase(locals.env, request) });
    }
  }

  if ((event?.event === "refund.processed" || event?.event === "charge.refunded") && reference) {
    await db.run(
      "UPDATE purchases SET status = 'refunded', problem = 'refund' WHERE paystack_reference = ? AND status = 'paid'",
      reference,
    );
  }

  await db.run(
    "UPDATE webhook_events SET processed_at = ? WHERE reference = ? AND processed_at IS NULL",
    nowIso(),
    reference,
  );
  return new Response("ok");
}
