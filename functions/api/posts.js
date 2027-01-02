// Publicités des membres : lecture publique, publication et retrait par le membre connecté.
import { readSession } from "../_session.js";
import { json, sb } from "../_lib.js";

const T = "/rest/v1/posts";
const MAX = 5;

async function videoId(raw) {
  const ok = (u) => u.protocol === "https:" && ["www.tiktok.com", "tiktok.com", "vm.tiktok.com", "vt.tiktok.com"].includes(u.hostname);
  try {
    let u = new URL(raw);
    if (!ok(u)) return null;
    if (u.hostname[0] === "v") u = new URL((await fetch(u, { redirect: "manual" })).headers.get("location"));
    const m = /\/video\/(\d+)/.exec(u.pathname);
    return ok(u) && m ? m[1] : null;
  } catch { return null; }
}

export async function onRequest({ request, env }) {
  const s = await readSession(env, request);
  try {
    if (request.method === "GET") {
      const mine = new URL(request.url).searchParams.has("mine");
      if (mine && !s) return json({ error: "Connecte-toi avec Google" }, 401);
      const filter = mine ? `&google_sub=eq.${encodeURIComponent(s.sub)}` : "";
      const rows = await sb(env, `${T}?select=id,google_sub,author,title,price,link,image,video_id&order=created_at.desc&limit=15${filter}`);
      return json({ posts: rows.map(({ google_sub, ...p }) => ({ ...p, mine: !!s && google_sub === s.sub })) });
    }
    if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
    if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "Demande invalide" }, 400);
    const b = await request.json().catch(() => ({}));
    const sub = encodeURIComponent(s.sub);
    if (request.method === "DELETE") {
      await sb(env, `${T}?id=eq.${encodeURIComponent(String(b.id || ""))}&google_sub=eq.${sub}`, { method: "DELETE" });
      return json({ ok: true });
    }
    if (request.method !== "POST") return json({ error: "Demande invalide" }, 405);
    const title = String(b.title || "").trim().slice(0, 200);
    const price = String(b.price || "").trim().slice(0, 30);
    const link = String(b.link || "").trim();
    const image = String(b.image || "");
    const video = String(b.video || "").trim();
    if (!title) return json({ error: "Écris une description" }, 400);
    if (link && !/^https:\/\/chat\.whatsapp\.com\/[\w?=&-]+$/.test(link)) return json({ error: "Lien de groupe WhatsApp invalide" }, 400);
    if (image && (image.length > 300000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image))) return json({ error: "Photo invalide ou trop lourde" }, 400);
    const id = video ? await videoId(video) : null;
    if (video && !id) return json({ error: "Lien de vidéo TikTok invalide" }, 400);
    if (!image && !id) return json({ error: "Ajoute une photo ou un lien TikTok" }, 400);
    const mine = await sb(env, `${T}?google_sub=eq.${sub}&select=id`);
    if (mine.length >= MAX) return json({ error: `Maximum ${MAX} annonces` }, 409);
    await sb(env, T, { method: "POST", body: { google_sub: s.sub, author: String(s.name || "Membre").slice(0, 40), title, price, link, image, video_id: id } });
    return json({ ok: true });
  } catch {
    return json({ error: "Erreur serveur" }, 500);
  }
}
