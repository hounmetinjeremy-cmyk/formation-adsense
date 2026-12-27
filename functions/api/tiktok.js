// Fil vidéo TikTok : lecture publique, ajout et retrait réservés aux membres connectés (gratuit).
import { readSession } from "../_session.js";
import { json, sb } from "../_lib.js";

const T = "/rest/v1/tiktok_videos";
const MAX_PER_USER = 5;

async function resolve(raw) {
  let url;
  try { url = new URL(String(raw || "").trim()); } catch { return null; }
  if (url.protocol !== "https:") return null;
  // Liens courts : on suit la redirection, uniquement depuis les domaines TikTok.
  if (["vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname)) {
    const r = await fetch(url.toString(), { redirect: "manual" });
    try { url = new URL(r.headers.get("location")); } catch { return null; }
  }
  if (!["www.tiktok.com", "tiktok.com"].includes(url.hostname)) return null;
  const m = /^\/@[\w.]+\/video\/(\d+)/.exec(url.pathname);
  if (!m) return null;
  // Vérifie que la vidéo est publique et récupère le vrai nom du compte.
  const o = await fetch("https://www.tiktok.com/oembed?url=" + encodeURIComponent("https://www.tiktok.com" + url.pathname));
  if (!o.ok) return null;
  const d = await o.json().catch(() => ({}));
  const h = /\/@([\w.]+)/.exec(d.author_url || "");
  return h ? { video_id: m[1], handle: h[1] } : null;
}

export async function onRequest({ request, env }) {
  const s = await readSession(env, request);
  try {
    if (request.method === "GET") {
      const rows = await sb(env, `${T}?select=video_id,handle,google_sub&order=created_at.desc&limit=50`);
      return json({ videos: (rows || []).map((r) => ({ id: r.video_id, handle: r.handle, mine: !!s && r.google_sub === s.sub })) });
    }
    if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
    if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "Demande invalide" }, 400);
    const b = await request.json().catch(() => ({}));
    const sub = encodeURIComponent(s.sub);
    if (request.method === "DELETE") {
      await sb(env, `${T}?video_id=eq.${encodeURIComponent(String(b.id || ""))}&google_sub=eq.${sub}`, { method: "DELETE" });
      return json({ ok: true });
    }
    if (request.method !== "POST") return json({ error: "Demande invalide" }, 405);
    const mine = await sb(env, `${T}?google_sub=eq.${sub}&select=video_id`);
    if (mine.length >= MAX_PER_USER) return json({ error: `Maximum ${MAX_PER_USER} vidéos par membre` }, 409);
    const v = await resolve(b.url);
    if (!v) return json({ error: "Colle le lien d'une vidéo TikTok publique" }, 400);
    try {
      await sb(env, T, { method: "POST", body: { ...v, google_sub: s.sub } });
    } catch {
      return json({ error: "Cette vidéo est peut-être déjà ajoutée" }, 409);
    }
    return json({ ok: true });
  } catch {
    return json({ error: "Erreur serveur" }, 500);
  }
}
