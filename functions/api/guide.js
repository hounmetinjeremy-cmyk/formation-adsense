// Sert les images guides (table guide_images) : /api/guide?n=adsense-accueil
export async function onRequestGet({ request, env }) {
  const n = (new URL(request.url).searchParams.get("n") || "").replace(/[^a-zA-Z0-9-]/g, "");
  if (!n) return new Response("Introuvable", { status: 404 });
  const r = await fetch(
    env.SUPABASE_URL + "/rest/v1/guide_images?name=eq." + n + "&select=data",
    {
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
      },
    }
  );
  if (!r.ok) return new Response("Introuvable", { status: 404 });
  const rows = await r.json();
  if (!rows.length || !rows[0].data) return new Response("Introuvable", { status: 404 });
  const hex = String(rows[0].data).replace(/^\\x/, "");
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
