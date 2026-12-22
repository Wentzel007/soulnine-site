// Light Codes pricing. The browser never decides a price.
// Reward codes (share + gift) may stack, capped at R90.
// Admin codes (percent, fixed, free, group) stand alone.

export const REWARD_STACK_CAP_CENTS = 9000;

const ADMIN_KINDS = new Set(["percent", "fixed", "free", "group"]);
const REWARD_KINDS = new Set(["reward_share", "reward_gift"]);

export function normaliseCode(input) {
  return String(input || "").trim().toUpperCase().replace(/\s+/g, "");
}

export function codeFamily(kind) {
  if (kind === "reward_share") return "share";
  if (kind === "reward_gift") return "gift";
  if (ADMIN_KINDS.has(kind)) return "admin";
  return "unknown";
}

/**
 * @param {object} code row
 * @param {{ productId: string, now: string }} ctx
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function validateCode(code, ctx) {
  if (!code) return { ok: false, reason: "unknown" };
  if (code.status === "inactive") return { ok: false, reason: "inactive" };
  if (code.status === "used") return { ok: false, reason: "used" };
  if (code.status === "expired") return { ok: false, reason: "expired" };
  if (code.status !== "active") return { ok: false, reason: "inactive" };
  if (code.expires_at && Date.parse(code.expires_at) <= Date.parse(ctx.now)) {
    return { ok: false, reason: "expired" };
  }
  if (code.max_uses != null && Number(code.uses_count) >= Number(code.max_uses)) {
    return { ok: false, reason: "used" };
  }
  if (code.product_id && code.product_id !== ctx.productId) {
    return { ok: false, reason: "product" };
  }
  if (!REWARD_KINDS.has(code.kind) && !ADMIN_KINDS.has(code.kind)) {
    return { ok: false, reason: "unknown" };
  }
  return { ok: true };
}

function discountFor(code, listPriceCents) {
  const list = Math.max(0, Math.round(Number(listPriceCents) || 0));
  if (code.kind === "free") return list;
  if (code.kind === "percent" || (code.kind === "group" && code.value_percent != null)) {
    const pct = Math.min(100, Math.max(0, Number(code.value_percent) || 0));
    return Math.min(list, Math.round((list * pct) / 100));
  }
  const fixed = Math.max(0, Math.round(Number(code.value_zar_cents) || 0));
  return Math.min(list, fixed);
}

const REASONS = {
  unknown: "That code is not one we recognise.",
  inactive: "That code is no longer active.",
  used: "That code has already been used.",
  expired: "That code has expired.",
  product: "That code does not apply to this product.",
  duplicate: "Enter each code once.",
  stack: "You can use one share code and one gift code together, or a single other code on its own.",
  empty: "Enter a code.",
};

export function reasonText(reason) {
  return REASONS[reason] || "That code cannot be used.";
}

/**
 * Quote a checkout. `codes` are already loaded rows, in the order typed.
 * Empty strings should be filtered by the caller.
 */
export function quote(listPriceCents, codes, ctx) {
  const list = Math.max(0, Math.round(Number(listPriceCents) || 0));
  const entered = codes.filter(Boolean);
  if (entered.length > 2) return { ok: false, reason: "stack" };

  const seen = new Set();
  for (const code of entered) {
    if (seen.has(code.id) || seen.has(code.code)) return { ok: false, reason: "duplicate" };
    seen.add(code.id);
    seen.add(code.code);
    const check = validateCode(code, ctx);
    if (!check.ok) return check;
  }

  const families = entered.map((c) => codeFamily(c.kind));
  if (entered.length === 2) {
    const set = new Set(families);
    const rewardPair = set.size === 2 && set.has("share") && set.has("gift");
    if (!rewardPair) return { ok: false, reason: "stack" };
  }
  if (families.includes("unknown")) return { ok: false, reason: "unknown" };

  const lines = entered.map((code) => ({
    id: code.id,
    code: code.code,
    kind: code.kind,
    family: codeFamily(code.kind),
    discountCents: discountFor(code, list),
  }));

  let discount = lines.reduce((sum, line) => sum + line.discountCents, 0);
  const rewardOnly = lines.length > 0 && lines.every((line) => line.family === "share" || line.family === "gift");
  if (rewardOnly && discount > REWARD_STACK_CAP_CENTS) {
    let room = REWARD_STACK_CAP_CENTS;
    for (const line of lines) {
      const allowed = Math.min(line.discountCents, room);
      line.discountCents = allowed;
      room -= allowed;
    }
    discount = REWARD_STACK_CAP_CENTS;
  }
  discount = Math.min(discount, list);
  // If the cap trimmed the lines, keep the stored total in step with them.
  const lined = lines.reduce((sum, line) => sum + line.discountCents, 0);
  discount = Math.min(discount, lined);

  const charge = list - discount;
  return {
    ok: true,
    listPriceCents: list,
    discountCents: discount,
    chargeCents: charge,
    skipPaystack: charge === 0,
    lines,
  };
}
