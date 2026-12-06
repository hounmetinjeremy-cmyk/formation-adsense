import { json, clean, sb } from "../_lib.js";

// Image -> texte avec Gemini (VISION_MODEL, défaut google/gemini-2.5-flash). Le texte est ensuite envoyé à /api/assistant.
export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const img = String(b.image || "");
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 700000) return json({ error: "Image invalide ou trop lourde" }, 400);
    if (!env.OPENROUTER_API_KEY) return json({ error: "Assistant non configuré" }, 500);
    const n = await sb(env, "/rest/v1/rpc/ai_take_quota", { method: "POST", body: { p_user: p.id, p_limit: +env.ASSISTANT_DAILY_LIMIT || 20 } });
    if (n < 0) return json({ error: "Limite de messages atteinte pour aujourd’hui" }, 429);
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.VISION_MODEL || "google/gemini-2.5-flash", max_tokens: 250, temperature: 0.2,
        messages: [{ role: "user", content: [
          { type: "text", text: "Décris cette capture d’écran en français, en 80 mots maximum : nom de l’application ou du site, titre de la page, boutons, onglets et menus visibles, textes importants, messages d’erreur ou de réussite. Sois factuel et précis." },
          { type: "image_url", image_url: { url: img } },
        ] }],
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((d.error && d.error.message) || `OpenRouter ${r.status}`);
    return json({ text: String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "").slice(0, 600) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
