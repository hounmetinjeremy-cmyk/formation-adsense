// Sert les images guides : /api/guide?f=adsense-accueil.jpg (ou ?n=adsense-accueil)
// 1) table guide_images (images allégées) 2) à défaut, bucket Storage "guides"
export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const raw = u.searchParams.get("f") || u.searchParams.get("n") || "";
  const n = raw.replace(/\.[a-zA-Z0-9]+$/, "").replace(/[^a-zA-Z0-9-]/g, "");
  if (!n) return new Response("Introuvable", { status: 404 });
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const h = { apikey: key, Authorization: "Bearer " + key };
  const r = await fetch(env.SUPABASE_URL + "/rest/v1/guide_images?name=eq." + n + "&select=data", { headers: h });
  if (r.ok) {
    const rows = await r.json();
    if (rows.length && rows[0].data) {
      const hex = String(rows[0].data).replace(/^\\x/, "");
      const bytes = new Uint8Array(hex.length / 2);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
      return new Response(bytes, {
        headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400" },
      });
    }
  }
  if (raw && /^[a-zA-Z0-9._-]+$/.test(raw)) {
    const s = await fetch(env.SUPABASE_URL + "/storage/v1/object/guides/" + raw, { headers: h });
    if (s.ok) {
      return new Response(s.body, {
        headers: {
          "Content-Type": s.headers.get("Content-Type") || "image/jpeg",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }
  }
  return new Response("Introuvable", { status: 404 });
}
