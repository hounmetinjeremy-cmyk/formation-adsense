import { json, clean, sb } from "../_lib.js";
import { readSession } from "../_session.js";

// Vidéo privée du bucket Supabase « videos » (kb_items.video_url = nom du fichier).
// Le lien /api/video?id=... ne expire jamais pour le membre : la vidéo passe par le serveur, qui vérifie à chaque lecture
// que la personne est connectée avec son compte Google et a payé. Aucun lien externe ne circule : un lien copié ne marche pas pour un autre.
const slugOf = (v) => String(v || "").replace(/[^a-z0-9-]/gi, "");

async function videoPath(env, slug) {
  const [k] = (await sb(env, `/rest/v1/kb_items?slug=eq.${slug}&active=eq.true&select=video_url`)) || [];
  return k && k.video_url;
}

export async function onRequestGet({ request, env }) {
  try {
    const s = await readSession(env, request);
    if (!s) return new Response("Connecte-toi d’abord", { status: 401 });
    const rows = await sb(env, `/rest/v1/profiles?google_sub=eq.${encodeURIComponent(s.sub)}&paid=is.true&select=id&limit=1`);
    if (!rows || !rows.length) return new Response("Accès réservé aux membres", { status: 403 });
    const path = await videoPath(env, slugOf(new URL(request.url).searchParams.get("id")));
    if (!path) return new Response("Vidéo introuvable", { status: 404 });
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    const range = request.headers.get("range");
    const up = await fetch(`${env.SUPABASE_URL}/storage/v1/object/authenticated/videos/${encodeURIComponent(path)}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, ...(range ? { Range: range } : {}) },
    });
    if (!up.ok && up.status !== 206) return new Response("Vidéo pas encore disponible", { status: 404 });
    const h = new Headers();
    for (const n of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      const v = up.headers.get(n);
      if (v) h.set(n, v);
    }
    if (!h.has("accept-ranges")) h.set("accept-ranges", "bytes");
    h.set("Cache-Control", "private, max-age=86400");
    h.set("Content-Disposition", "inline");
    h.set("X-Content-Type-Options", "nosniff");
    return new Response(up.body, { status: up.status, headers: h });
  } catch {
    return new Response("Erreur serveur", { status: 500 });
  }
}

// Utilisé par le chat : renvoie le lien permanent de la vidéo (réservé aux membres).
export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const slug = slugOf(b.id);
    if (!(await videoPath(env, slug))) return json({ error: "Vidéo introuvable" }, 404);
    return json({ url: `/api/video?id=${slug}` });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
