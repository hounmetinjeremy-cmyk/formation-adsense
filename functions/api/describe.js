import { json, clean, sb } from "../_lib.js";

// Analyse la capture avec un modèle vision OpenRouter. VISION_MODEL est configurable
// indépendamment du modèle de conversation ASSISTANT_MODEL.
export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);

    const img = String(b.image || "");
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 1400000) {
      return json({ error: "Image invalide ou trop lourde (maximum 1 Mo environ)." }, 400);
    }
    if (!env.OPENROUTER_API_KEY) return json({ error: "Assistant non configuré" }, 500);

    // Le quota est décompté une seule fois dans /api/assistant, pas ici.
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://formation-adsense.pages.dev",
        "X-Title": "FAM - Coach de formation"
      },
      body: JSON.stringify({
        model: env.VISION_MODEL || "google/gemini-2.5-flash",
        max_tokens: 1400,
        temperature: 0.1,
        messages: [{
          role: "user",
          content: [
            {
              type: "text",
              text: `Tu es un moteur professionnel de lecture et d'analyse de captures d'écran pour un coach de formation numérique.
Examine toute l'image, de haut en bas et de gauche à droite. Lis et retranscris fidèlement autant de texte visible que possible : titres, paragraphes, champs, valeurs, URL, noms de menus, boutons, onglets, notifications, dates, chiffres, codes et messages d'erreur. Respecte les accents, nombres et libellés ; indique [illisible] uniquement si nécessaire.
Ensuite, décris brièvement l'application ou le site, la page ouverte, l'état affiché et les éléments importants. Si la capture montre une procédure, précise l'étape où se trouve l'utilisateur et ce qui semble manquer. Ne devine jamais les informations masquées ou illisibles. Distingue clairement le texte réellement visible de tes observations.
Réponds en français avec cette structure :
TEXTE RECONNU :
[transcription organisée]
ANALYSE DE L'ÉCRAN :
[application, page, état, boutons/menus pertinents]
ERREURS OU ALERTES :
[message exact ou « Aucune visible »]
NIVEAU DE CONFIANCE :
[élevé, moyen ou faible et raison]
Sois exhaustif mais concis. Ne donne pas d'instructions à l'utilisateur : le coach s'en chargera.`
            },
            { type: "image_url", image_url: { url: img, detail: "high" } }
          ]
        }]
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const message = data && data.error && data.error.message;
      return json({ error: message || `Analyse image indisponible (OpenRouter ${r.status})` }, 502);
    }
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const text = Array.isArray(content)
      ? content.map((part) => typeof part === "string" ? part : (part && part.text) || "").join("\\n")
      : String(content || "");
    if (!text.trim()) return json({ error: "Le modèle vision n'a pas pu lire cette capture." }, 502);
    return json({ text: text.slice(0, 5200), model: env.VISION_MODEL || "google/gemini-2.5-flash" });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
