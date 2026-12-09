import { sb } from "../../_lib.js";

// GET /api/guide/<nom> : sert une image du guide depuis la table guide_images (colonne data).
// Le nom peut etre donne avec ou sans extension (adsense-accueil ou adsense-accueil.webp).
const kind = (b) =>
  b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 ? "image/webp" : b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : "application/octet-stream";

export async function onRequestGet({ params, env }) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return new Response("Service non configure", { status: 500 });
  const raw = String(params.name || "");
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(raw)) return new Response("Introuvable", { status: 404 });
  const names = [...new Set([raw, raw.replace(/\.(webp|png|jpe?g|gif)$/i, "")])];
  try {
    for (const n of names) {
      const rows = await sb(env, `/rest/v1/guide_images?name=eq.${encodeURIComponent(n)}&select=data&limit=1`);
      if (!rows || !rows.length) continue;
      let hex = String(rows[0].data || "");
      if (hex.startsWith("\\x")) hex = hex.slice(2);
      const pairs = hex.match(/../g) || [];
      if (!pairs.length) continue;
      const bytes = Uint8Array.from(pairs, (h) => parseInt(h, 16));
      return new Response(bytes, { headers: { "Content-Type": kind(bytes), "Cache-Control": "public, max-age=300" } });
    }
  } catch (e) {
    return new Response("Erreur serveur", { status: 500 });
  }
  return new Response("Introuvable", { status: 404 });
}
