import { json, clean, sb } from "../_lib.js";

// Enregistre la réaction (emoji) d’un membre sous un message du coach. Une réaction par message, modifiable.
const OK = ["👍", "❤️", "😊", "🔥", "🙏"];

export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const key = String(b.key || "").replace(/[^a-z0-9]/gi, "").slice(0, 32);
    const emoji = String(b.emoji || "");
    if (!key) return json({ error: "Message inconnu" }, 400);
    await sb(env, `/rest/v1/ai_reactions?user_id=eq.${p.id}&msg_key=eq.${key}`, { method: "DELETE" });
    if (!emoji) return json({ ok: true });
    if (!OK.includes(emoji)) return json({ error: "Réaction inconnue" }, 400);
    await sb(env, "/rest/v1/ai_reactions", { method: "POST", body: { user_id: p.id, msg_key: key, snippet: String(b.snippet || "").slice(0, 120), emoji } });
    return json({ ok: true });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
