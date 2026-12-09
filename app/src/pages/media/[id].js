export const prerender = false;

export async function GET({ params, locals }) {
  if (!locals.env.FILES) return new Response("Coming soon.", { status: 404 });
  const file = await locals.db.first("SELECT * FROM files WHERE id = ? AND visibility = 'public' AND ready = 1", params.id);
  if (!file) return new Response("Not found", { status: 404 });
  const object = await locals.env.FILES.get(file.r2_key);
  if (!object) return new Response("Not found", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": file.mime || "application/octet-stream",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
