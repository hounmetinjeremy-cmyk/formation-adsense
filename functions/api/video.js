import { json, clean, sb } from "../_lib.js";

// Lien temporaire (2 h) vers une vidéo privée du bucket Supabase « videos », réservé aux membres qui ont payé.
// La vidéo est reliée à une fiche : kb_items.video_url = nom du fichier dans le bucket.
export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const slug = String(b.id || "").replace(/[^a-z0-9-]/gi, "");
    const [k] = (await sb(env, `/rest/v1/kb_items?slug=eq.${slug}&active=eq.true&select=video_url`)) || [];
    if (!k || !k.video_url) return json({ error: "Vidéo introuvable" }, 404);
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    const r = await fetch(`${env.SUPABASE_URL}/storage/v1/object/sign/videos/${encodeURIComponent(k.video_url)}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 7200 }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.signedURL) return json({ error: "Vidéo pas encore disponible" }, 404);
    return json({ url: `${env.SUPABASE_URL}/storage/v1${d.signedURL}` });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
