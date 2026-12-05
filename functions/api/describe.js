import { json, clean, sb } from "../_lib.js";
// Image -> texte avec le meme modele que l'assistant (VISION_MODEL, defaut deepseek/deepseek-v4.1-flash).
// Le texte est ensuite envoye a /api/assistant.
// Options : AI_CAPTURE_LIMIT (defaut 2 captures par utilisateur), AI_TOKEN_LIMIT (defaut 500000).
const MODEL = (env) => env.VISION_MODEL || "deepseek/deepseek-v4.1-flash";
const TOKEN_LIMIT = (env) => +env.AI_TOKEN_LIMIT || 500000;
const CAPTURE_LIMIT = (env) => +env.AI_CAPTURE_LIMIT || 2;

export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const img = String(b.image || "");
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 700000) return json({ error: "Image invalide ou trop lourde" }, 400);
    if (!env.OPENROUTER_API_KEY) return json({ error: "Assistant non configuré" }, 500);
    // Quotas : 2 captures d'ecran par utilisateur et plafond global de tokens.
    const q = await sb(env, "/rest/v1/rpc/ai_quota_left", { method: "POST", body: { p_user: p.id, p_tokens: TOKEN_LIMIT(env), p_captures: CAPTURE_LIMIT(env) } });
    if (q && +q.captures_left <= 0) return json({ error: "Limite de captures d’écran atteinte (2 par utilisateur)" }, 429);
    if (q && +q.tokens_left <= 0) return json({ error: "Crédit de messages IA épuisé" }, 429);
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL(env),
        max_tokens: 150,
        temperature: 0.2,
        // Hebergeur le moins cher, bascule automatique si sature.
        provider: { sort: "price", allow_fallbacks: true },
        usage: { include: true },
        messages: [{ role: "user", content: [
          { type: "text", text: "Décris cette capture d’écran en français, en 50 mots maximum : écran affiché, boutons et onglets visibles, messages d’erreur, texte important. Sois factuel." },
          { type: "image_url", image_url: { url: img } },
        ] }],
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((d.error && d.error.message) || `OpenRouter ${r.status}`);
    const tokens = +((d.usage || {}).total_tokens) || 0;
    // Decompte seulement apres un appel reussi.
    try {
      await sb(env, "/rest/v1/rpc/ai_take_capture", { method: "POST", body: { p_user: p.id, p_limit: CAPTURE_LIMIT(env) } });
      if (tokens) await sb(env, "/rest/v1/rpc/ai_add_tokens", { method: "POST", body: { p_user: p.id, p_tokens: tokens, p_limit: TOKEN_LIMIT(env) } });
    } catch {}
    return json({ text: String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "").slice(0, 400) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
