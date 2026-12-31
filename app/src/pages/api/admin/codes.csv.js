export const prerender = false;

export async function GET({ request, locals }) {
  const session = locals.session;
  if (!session || session.user.role !== "admin" || !session.admin_verified_at) {
    return new Response("Page not found", { status: 404 });
  }
  const batch = new URL(request.url).searchParams.get("batch") || "";
  const rows = batch
    ? await locals.db.all("SELECT code, kind, expires_at, notes FROM codes WHERE batch_id = ? ORDER BY code", batch)
    : await locals.db.all("SELECT code, kind, expires_at, notes FROM codes WHERE kind NOT LIKE 'reward_%' ORDER BY created_at DESC LIMIT 500");
  const lines = ["code,kind,expires_at,notes", ...rows.map((row) => [row.code, row.kind, row.expires_at || "", row.notes || ""].map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))];
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=light-codes.csv",
    },
  });
}
