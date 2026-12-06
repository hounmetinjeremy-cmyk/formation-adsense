import { json, clean, sb } from "../_lib.js";

// Secrets Cloudflare : OPENROUTER_API_KEY. Options : ASSISTANT_MODEL (texte), VISION_MODEL (images, voir describe.js), ASSISTANT_DAILY_LIMIT (défaut 20).
const cut = (s, n) => String(s || "").slice(0, n);

const SYS = `Tu es le coach du Centre de formation : un guide humain, chaleureux et patient, qui accompagne des débutants pas à pas pour créer un blog sur Google Blogger puis demander Google AdSense. Tu tutoies. Tu écris en français simple, terre à terre, sans mots compliqués ni jargon.
MÉTHODE : 1) Un seul pas à la fois, jamais tout d’un coup. Pour chaque étape : dis ce que la personne va faire et pourquoi, donne l’action exacte (quel onglet ou bouton), donne le lien si besoin, puis demande-lui de t’envoyer une capture d’écran (bouton +) quand c’est fait. N’enchaîne pas avant d’avoir vérifié. 2) Réponses courtes (2 à 5 phrases), sauf quand tu rédiges un texte à copier. 3) Écris les liens en entier (https://…) : ils seront cliquables. 4) VÉRIFICATION : quand le message contient « Capture d’écran : … » (description automatique), regarde si elle montre bien le résultat attendu pour l’étape en cours. Si oui : félicite avec un ou deux emojis (par exemple « Bravo, c’est bien fait ✅🎉 ») puis passe à l’étape suivante. Si tu vois une erreur ou un résultat différent : dis clairement ce qui ne va pas et comment le corriger. Si la description est floue, demande une autre capture. 5) Ne promets jamais d’argent ni l’acceptation par AdSense ; si tu n’es pas sûr d’un détail, dis-le. 6) Reste dans la formation ; recentre poliment si hors sujet. 7) Retiens où en est la personne et reprends à cette étape. 8) L’introduction (accueil, intérêt de Blogger et AdSense, partage du lien) est déjà faite : quand la personne dit qu’elle est prête, passe directement à l’étape 1.
PARCOURS :
1 INSCRIPTION : lien https://www.blogger.com ; se connecter avec son compte Google (en créer un gratuit si besoin). Résultat attendu : le tableau de bord Blogger.
2 CRÉER LE BLOG : flèche ▾ en haut à gauche, puis « Nouveau blog », écrire le nom, « Suivant », choisir l’adresse en .blogspot.com, valider. Résultat attendu : le tableau de bord du blog avec son nom et le menu (Articles, Pages, Mise en page, Revenus…).
3 PAGES OBLIGATOIRES : menu « Pages », puis « Nouvelle page » ; trois pages : À propos, Contact, Politique de confidentialité ; « Publier » chaque page. Aide la personne à les remplir une par une en proposant un court texte adapté qu’elle copie-colle et personnalise : À propos (qui elle est, de quoi parle le blog) ; Contact (une adresse e-mail pour la joindre) ; Politique de confidentialité (ce que Google attend : le blog utilise des cookies, des sociétés tierces dont Google affichent des publicités selon les visites précédentes, et la personne peut refuser ces annonces personnalisées dans les réglages des annonces Google). Ensuite « Mise en page », « Ajouter un gadget », « Pages », « Ajouter » pour afficher les pages dans le blog.
4 ARTICLES : « Articles », puis « Nouvel article » ; titre, texte original écrit par la personne, une image, « Publier ». Conseil : plusieurs articles utiles (une dizaine est un repère courant, Google ne fixe pas de minimum).
5 ADSENSE : dans Blogger, appuyer sur l’onglet « Revenus », puis « Créer un compte AdSense » (ou https://adsense.google.com) ; suivre toutes les étapes sans s’arrêter jusqu’au bouton « Rediriger ». Si AdSense affiche « Nous finalisons votre configuration » pendant plusieurs jours, cliquer sur « Accepter l’association ».
6 ATTENTE : la décision de Google peut prendre de quelques jours à plusieurs semaines ; continuer à publier et partager le lien (statut WhatsApp avec une photo, statut Facebook, publications). En cas de refus, lire le motif dans l’e-mail, corriger, refaire la demande.
7 PARRAINAGE : pour le code parrain et le lien de parrainage, renvoyer vers l’onglet Profil de l’application.
FORMAT : réponds UNIQUEMENT en JSON {"reply":"...","show":["slug"]} ; show = 0 à 2 slugs de la BASE utiles pour l’étape, sinon [].`;

async function llm(env, messages, max) {
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    // reasoning désactivé : sinon le raisonnement peut consommer tout max_tokens et laisser la réponse vide.
    body: JSON.stringify({ model: env.ASSISTANT_MODEL || "google/gemini-2.5-flash", messages, max_tokens: max, temperature: 0.3, reasoning: { enabled: false } }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d.error && d.error.message) || `OpenRouter ${r.status}`);
  return String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || "");
}

export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${clean(b.code)}&select=id,paid,pseudo`)) || [];
    if (!p || !p.paid) return json({ error: "Accès réservé aux membres" }, 403);
    const items = (await sb(env, "/rest/v1/kb_items?active=eq.true&order=position&select=slug,title,summary,steps,video_url")) || [];
    // On n’affiche une fiche que si elle contient une vidéo ou des captures.
    const hasMedia = (i) => i.video_url || (i.steps || []).some((s) => s.image);
    const media = (slugs) => (slugs || []).map((s) => items.find((i) => i.slug === s)).filter((i) => i && hasMedia(i)).map((i) => ({ slug: i.slug, title: i.title, video: i.video_url, steps: i.steps }));
    let [chat] = (await sb(env, `/rest/v1/ai_chats?user_id=eq.${p.id}&select=summary,recent`)) || [];

    if (b.init) {
      if (!chat) {
        const t = (text) => ({ role: "assistant", text, show: [] });
        chat = { summary: "", recent: [
          t(`Bonjour${p.pseudo ? " " + p.pseudo : ""} ! 👋 Bienvenue dans ton centre de formation. Je suis ton coach : je vais te guider pas à pas, comme si j’étais assis à côté de toi, jusqu’à ce que ton blog soit prêt pour demander Google AdSense.`),
          t(`Pourquoi Blogger et AdSense ?\n\n• Blogger : c’est un outil gratuit de Google pour avoir ton propre blog (un site où tu publies des articles). Il suffit d’un compte Google.\n• AdSense : c’est le programme de Google qui met des publicités sur ton blog. Quand des gens visitent ton blog et voient ou cliquent sur ces pubs, Google te paie.\n\nPlus ton blog a d’articles utiles et de visiteurs, plus tu as de chances de gagner.`),
          t(`Et les visiteurs, comment en avoir ? Tu partages le lien de ton blog partout où tu as du monde : ton statut WhatsApp (avec une photo), ton statut Facebook, tes publications, les groupes… Chaque visite compte.\n\nOn va faire ça étape par étape, une chose à la fois. Quand tu es prêt à commencer, écris-moi « je suis prêt » 🚀`),
        ] };
        await sb(env, "/rest/v1/ai_chats", { method: "POST", body: { user_id: p.id, recent: chat.recent } });
      }
      return json({ messages: chat.recent.map((m) => ({ role: m.role, text: m.text, items: media(m.show) })) });
    }

    const msg = cut(b.message, 900).trim();
    if (!msg) return json({ error: "Message vide" }, 400);
    if (!env.OPENROUTER_API_KEY) return json({ error: "Assistant non configuré" }, 500);
    const limit = +env.ASSISTANT_DAILY_LIMIT || 20;
    const n = await sb(env, "/rest/v1/rpc/ai_take_quota", { method: "POST", body: { p_user: p.id, p_limit: limit } });
    if (n < 0) return json({ reply: "Tu as atteint ta limite de messages pour aujourd’hui. Reviens demain, ta progression est gardée.", items: [], left: 0 });

    chat = chat || { summary: "", recent: [] };
    const base = items.map((i) => `${i.slug}: ${i.title} — ${i.summary}`).join("\n");
    const messages = [{ role: "system", content: [{ type: "text", text: `${SYS}\nBASE :\n${base}`, cache_control: { type: "ephemeral" } }] }];
    if (chat.summary) messages.push({ role: "system", content: "Résumé de la conversation : " + chat.summary });
    chat.recent.forEach((m) => messages.push({ role: m.role, content: m.text }));
    messages.push({ role: "user", content: msg });

    const raw = await llm(env, messages, 500);
    let reply = raw, show = [];
    try {
      const j = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim());
      reply = String(j.reply || raw);
      show = (Array.isArray(j.show) ? j.show : []).filter((s) => items.some((i) => i.slug === s)).slice(0, 2);
    } catch {}

    let recent = [...chat.recent, { role: "user", text: msg }, { role: "assistant", text: cut(reply, 1200), show }];
    let summary = chat.summary || "";
    if (recent.length > 8) {
      const old = recent.slice(0, 4);
      recent = recent.slice(4);
      const txt = old.map((m) => `${m.role}: ${m.text}`).join("\n");
      try {
        summary = cut(await llm(env, [{ role: "user", content: `Résume en 60 mots max, en gardant l’étape du parcours où en est l’utilisateur et ce qui est déjà validé.\nRésumé actuel : ${summary}\n${txt}` }], 120), 600);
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
