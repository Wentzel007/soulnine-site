// Paystack signature check and amount check. No card data is handled here.

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function paystackSignature(rawBody, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const data = typeof rawBody === "string" ? new TextEncoder().encode(rawBody) : rawBody;
  const sig = await crypto.subtle.sign("HMAC", key, data);
  return toHex(sig);
}

export async function verifyPaystackSignature(rawBody, header, secret) {
  if (!header || !secret || rawBody == null) return false;
  const expected = (await paystackSignature(rawBody, secret)).toLowerCase();
  const got = String(header).trim().toLowerCase();
  if (expected.length !== got.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

/**
 * Compare a stored purchase with Paystack's verify payload (data object).
 * Amount is in cents (ZAR subunits). Currency must be ZAR.
 */
export function paymentMatches(purchase, verified) {
  if (!purchase || !verified) return { ok: false, reason: "missing" };
  if (String(verified.status || "").toLowerCase() !== "success") return { ok: false, reason: "status" };
  if (String(verified.reference || "") !== String(purchase.paystack_reference || "")) {
    return { ok: false, reason: "reference" };
  }
  if (Number(verified.amount) !== Number(purchase.amount_zar_cents)) return { ok: false, reason: "amount" };
  if (String(verified.currency || "").toUpperCase() !== "ZAR") return { ok: false, reason: "currency" };
  return { ok: true };
}

export async function initializeTransaction(fetchImpl, { secret, email, amountCents, reference, callbackUrl }) {
  const res = await fetchImpl("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      amount: amountCents,
      currency: "ZAR",
      reference,
      callback_url: callbackUrl,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.status || !body.data?.authorization_url) {
    return { ok: false, message: body.message || "Paystack did not start the payment." };
  }
  return { ok: true, authorizationUrl: body.data.authorization_url, accessCode: body.data.access_code || "" };
}

export async function verifyTransaction(fetchImpl, { secret, reference }) {
  const res = await fetchImpl(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.status || !body.data) {
    return { ok: false, message: body.message || "Paystack could not verify that payment." };
  }
  return { ok: true, data: body.data };
}
