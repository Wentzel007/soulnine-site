import { sha256 } from "../../server/auth.js";
import { nowIso } from "../../server/http.js";

export const prerender = false;

export async function GET({ params, locals }) {
  const token = params.token || "";
  const row = await locals.db.first(
    `SELECT t.file_id, f.r2_key, f.filename, f.mime, f.ready
     FROM download_tokens t JOIN files f ON f.id = t.file_id
     WHERE t.token_hash = ? AND t.expires_at > ?`,
    await sha256(token),
    nowIso(),
  );
  if (!row || !row.ready || !locals.env.FILES) return new Response("Coming soon. That file is not available on this preview.", { status: 404 });
  const object = await locals.env.FILES.get(row.r2_key);
  if (!object) return new Response("That file is not in storage yet.", { status: 404 });
  const filename = String(row.filename || "download").replace(/["\r\n]/g, "");
  return new Response(object.body, {
    headers: {
      "Content-Type": row.mime || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
