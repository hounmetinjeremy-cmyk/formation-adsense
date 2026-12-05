import { json, clean, sb } from "../_lib.js";
// Secrets Cloudflare : OPENROUTER_API_KEY.
// Options : ASSISTANT_MODEL (defaut deepseek/deepseek-v4.1-flash), VISION_MODEL (images, voir describe.js),
// ASSISTANT_DAILY_LIMIT (messages/jour, defaut 20), AI_TOKEN_LIMIT (defaut 500000), AI_CAPTURE_LIMIT (defaut 2).
const cut = (s, n) => String(s || "").slice(0, n);
const MODEL = (env) => env.ASSISTANT_MODEL || "deepseek/deepseek-v4.1-flash";
const TOKEN_LIMIT = (env) => +env.AI_TOKEN_LIMIT || 500000;
const CAPTURE_LIMIT = (env) => +env.AI_CAPTURE_LIMIT || 2;
const SYS = "Tu es l’assistant du Centre de formation. Tout se passe sur Google Blogger puis Google AdSense. Réponds en français, 3 phrases maximum, concret, étape par étape, sans promettre de revenus. Si la question est hors sujet, recentre sur la formation. BASE DE CONNAISSANCE (Blogger puis AdSense) : 1) Blogger : blogger.com, «Créer un blog», nom + adresse en .blogspot.com, modèle simple et rapide. 2) Pages obligatoires dans Blogger : Tableau de bord > Pages > Nouvelle page : «À propos», «Contact», «Politique de confidentialité» (mentionner les cookies publicitaires Google). 3) Articles : 8 à 15 articles originaux de 600 mots minimum, en français, avec titre clair, une image, des sous-titres, sans copier-coller. 4) Réglages : Paramètres > Confidentialité > rendre le blog visible sur les moteurs de recherche ; ajouter un menu avec les pages. 5) AdSense : adsense.google.com, «S'inscrire», coller l'adresse du blog, pays, accepter les conditions, puis ajouter le code AdSense dans Blogger > Thème > Modifier le HTML (ou via le widget) et attendre la validation (de quelques jours à quelques semaines). 6) Après acceptation : créer des blocs d'annonces, respecter les règles (pas de clics frauduleux, pas de contenu interdit), paiement à partir de 100 USD par virement ou Western Union. 7) Parrainage : 500 FCFA par filleul qui paie, retrait depuis l'application. Réponds UNIQUEMENT en JSON : {\«reply\»:\«...\»,\«show\»:[\«slug\»]} où show = 0 à 2 slugs de la BASE dont il faut afficher les captures et vidéos.";

// Appel OpenRouter : routage vers l'hebergeur le moins cher (sort=price),
// bascule automatique si un fournisseur est sature (allow_fallbacks), cache de prompt actif.
async function llm(env, messages, max) {
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL(env),
      messages,
      max_tokens: max,
      temperature: 0.3,
      // reasoning desactive : sinon le raisonnement peut consommer tout max_tokens et laisser la reponse vide.
      reasoning: { enabled: false },
      provider: { sort: "price", allow_fallbacks: true },
      usage: { include: true },
    }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d.error && d.error.message) || `OpenRouter ${r.status}`);
  const u = d.usage || {};
  return {
    text: String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || ""),
    tokens: +u.total_tokens || 0,
  };
}

// Decompte les tokens consommes sur le quota global de l'utilisateur.
async function spend(env, userId, tokens) {
  if (!tokens) return;
  try {
    await sb(env, "/rest/v1/rpc/ai_add_tokens", { method: "POST", body: { p_user: userId, p_tokens: tokens, p_limit: TOKEN_LIMIT(env) } });
  } catch {}
}

export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid,pseudo`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const items = (await sb(env, "/rest/v1/kb_items?active=eq.true&order=position&select=slug,title,summary,steps,video_url")) || [];
    const media = (slugs) => (slugs || []).map((s) => items.find((i) => i.slug === s)).filter(Boolean).map((i) => ({ slug: i.slug, title: i.title, video: i.video_url, steps: i.steps }));
    let [chat] = (await sb(env, `/rest/v1/ai_chats?user_id=eq.${p.id}&select=summary,recent`)) || [];
    if (b.init) {
      if (!chat) {
        const hello = `Salut${p.pseudo ? " " + p.pseudo : ""} ! Bienvenue dans le centre de formation. Tout se passe sur Google Blogger : tu y crées ton blog, tu le remplis, puis tu le relies à AdSense. Pour t’inscrire, va sur blogger.com, connecte-toi avec ton compte Google et clique sur « Créer un blog ». Regarde la vidéo et les étapes ci-dessous, puis pose-moi tes questions.`;
        chat = { summary: "", recent: [{ role: "assistant", text: hello, show: ["welcome"] }] };
        await sb(env, "/rest/v1/ai_chats", { method: "POST", body: { user_id: p.id, recent: chat.recent } });
      }
      return json({ messages: chat.recent.map((m) => ({ role: m.role, text: m.text, items: media(m.show) })) });
    }
    const msg = cut(b.message, 500).trim();
    if (!msg) return json({ error: "Message vide" }, 400);
    if (!env.OPENROUTER_API_KEY) return json({ error: "Assistant non configuré" }, 500);
    const limit = +env.ASSISTANT_DAILY_LIMIT || 20;
    const n = await sb(env, "/rest/v1/rpc/ai_take_quota", { method: "POST", body: { p_user: p.id, p_limit: limit } });
    if (n < 0) return json({ reply: "Tu as atteint ta limite de messages pour aujourd’hui. Reviens demain, ta progression est gardée.", items: [], left: 0 });
    // Plafond global de tokens par utilisateur.
    const q = await sb(env, "/rest/v1/rpc/ai_quota_left", { method: "POST", body: { p_user: p.id, p_tokens: TOKEN_LIMIT(env), p_captures: CAPTURE_LIMIT(env) } });
    if (q && +q.tokens_left <= 0) return json({ reply: "Ton crédit de messages IA est épuisé. Reviens demain, ta progression est gardée.", items: [], left: 0 });
    chat = chat || { summary: "", recent: [] };
    const base = items.map((i) => `${i.slug}: ${i.title} — ${i.summary}`).join("\n");
    // Le guide fixe de la formation est marque pour le cache : facture une seule fois par session.
    const messages = [{ role: "system", content: [{ type: "text", text: `${SYS}\nBASE :\n${base}`, cache_control: { type: "ephemeral" } }] }];
    if (chat.summary) messages.push({ role: "system", content: "Résumé de la conversation : " + chat.summary });
    chat.recent.forEach((m) => messages.push({ role: m.role, content: m.text }));
    messages.push({ role: "user", content: msg });
    const out = await llm(env, messages, 350);
    await spend(env, p.id, out.tokens);
    const raw = out.text;
    let reply = raw, show = [];
    try {
      const j = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim());
      reply = String(j.reply || raw);
      show = (Array.isArray(j.show) ? j.show : []).filter((s) => items.some((i) => i.slug === s)).slice(0, 2);
    } catch {}
    let recent = [...chat.recent, { role: "user", text: msg }, { role: "assistant", text: cut(reply, 700), show }];
    let summary = chat.summary || "";
    if (recent.length > 8) {
      const old = recent.slice(0, 4);
      recent = recent.slice(4);
      const txt = old.map((m) => `${m.role}: ${m.text}`).join("\n");
      try {
        const s = await llm(env, [{ role: "user", content: `Résume en 60 mots max, en gardant l’étape où en est l’utilisateur.\nRésumé actuel : ${summary}\n${txt}` }], 120);
        await spend(env, p.id, s.tokens);
        summary = cut(s.text, 600);
      } catch {
        summary = cut(summary + " " + old.filter((m) => m.role === "user").map((m) => m.text).join(" | "), 600);
      }
    }
    await sb(env, `/rest/v1/ai_chats?user_id=eq.${p.id}`, { method: "PATCH", body: { summary, recent, updated_at: new Date().toISOString() } });
    return json({ reply, items: media(show), left: Math.max(0, limit - n) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
