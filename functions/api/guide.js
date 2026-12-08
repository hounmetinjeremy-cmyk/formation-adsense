import { readSession } from "../_session.js";
import { sb } from "../_lib.js";

// Images guides (captures du tutoriel) du bucket privé « guides » : /api/guide?f=nom.jpg
// Réservé aux membres connectés qui ont payé : un lien copié ou lu par un robot ne donne rien.
export async function onRequestGet({ request, env }) {
  try {
    const s = await readSession(env, request);
    if (!s) return new Response("Connecte-toi d’abord", { status: 401 });
    const rows = await sb(env, `/rest/v1/profiles?google_sub=eq.${encodeURIComponent(s.sub)}&paid=is.true&select=id&limit=1`);
    if (!rows || !rows.length) return new Response("Accès réservé aux membres", { status: 403 });
    const f = new URL(request.url).searchParams.get("f") || "";
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(f) || f.includes("..")) return new Response("Fichier invalide", { status: 400 });
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    const up = await fetch(`${env.SUPABASE_URL}/storage/v1/object/authenticated/guides/${encodeURIComponent(f)}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!up.ok) return new Response("Introuvable", { status: 404 });
    const h = new Headers();
    const ct = up.headers.get("content-type") || "application/octet-stream";
    if (!/^image\//.test(ct)) return new Response("Type non autorisé", { status: 415 });
    h.set("content-type", ct);
    h.set("Cache-Control", "private, max-age=86400");
    h.set("X-Content-Type-Options", "nosniff");
    return new Response(up.body, { status: 200, headers: h });
  } catch {
    return new Response("Erreur serveur", { status: 500 });
  }
}
