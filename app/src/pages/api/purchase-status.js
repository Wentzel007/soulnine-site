export const prerender = false;

export async function GET({ request, locals }) {
  const ref = new URL(request.url).searchParams.get("ref") || "";
  if (!/^[-A-Za-z0-9_]+$/.test(ref)) return Response.json({ status: "unknown" });
  const row = await locals.db.first("SELECT status FROM purchases WHERE paystack_reference = ?", ref);
  return Response.json({ status: row?.status || "unknown" });
}
