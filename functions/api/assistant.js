import { json, clean, sb } from "../_lib.js";

// Secrets Cloudflare : OPENROUTER_API_KEY. Options : ASSISTANT_MODEL (texte), VISION_MODEL (images, voir describe.js), ASSISTANT_DAILY_LIMIT (défaut 20).
const cut = (s, n) => String(s || "").slice(0, n);

// Textes prêts à copier (affichés dans le chat avec un bouton Copier, voir centre-extras.js).
const DEF = { nom: "[nom du blog]", url: "[adresse du blog]", email: "[ton e-mail]", auteur: "[ton prénom]", theme: "[sujet de ton blog]" };
const TPL = {
  confidentialite: { title: "Politique de confidentialité", body: `Politique de confidentialité de {nom}\n\nDernière mise à jour : {date}\n\nBienvenue sur {nom} ({url}). Le respect de ta vie privée est important pour nous. Cette page explique quelles informations sont collectées quand tu visites ce site et comment elles sont utilisées.\n\n1. Informations collectées\nQuand tu visites ce site, des informations techniques peuvent être enregistrées automatiquement : adresse IP, type de navigateur, pages visitées, date et heure de la visite. Nous ne te demandons aucune information personnelle, sauf si tu nous écris volontairement (par exemple par e-mail ou en laissant un commentaire).\n\n2. Cookies\nCe site utilise des cookies pour améliorer ton expérience et mesurer l’audience. Tu peux les refuser ou les supprimer à tout moment dans les réglages de ton navigateur.\n\n3. Publicités Google AdSense\nCe site utilise Google AdSense pour afficher des publicités. Des sociétés tierces, dont Google, utilisent des cookies pour diffuser des annonces en fonction de tes visites précédentes sur ce site ou sur d’autres sites. Tu peux désactiver la personnalisation des annonces dans les Paramètres des annonces Google : https://www.google.com/settings/ads. Tu peux aussi consulter https://www.aboutads.info pour refuser les cookies de certains autres fournisseurs.\n\n4. Liens vers d’autres sites\nCe site peut contenir des liens vers d’autres sites. Nous ne sommes pas responsables de leur contenu ni de leur politique de confidentialité.\n\n5. Contact\nPour toute question sur cette politique, écris-nous à : {email}\n\nEn utilisant ce site, tu acceptes cette politique de confidentialité. Nous pouvons la modifier ; la date de mise à jour est indiquée en haut de la page.` },
  apropos: { title: "Page À propos", body: `À propos de {nom}\n\nBienvenue sur {nom} ! Je m’appelle {auteur} et je suis l’auteur de ce blog.\n\nCe blog parle de {theme}. Mon but est de partager des informations utiles, claires et simples, que tu peux comprendre et utiliser tout de suite.\n\nTout le contenu publié ici est écrit par moi et mis à jour régulièrement. Si tu as une question, une idée de sujet ou une remarque, n’hésite pas à me contacter : {email}\n\nMerci de ta visite et à bientôt sur {nom} !` },
  contact: { title: "Page Contact", body: `Contact\n\nTu as une question, une suggestion ou une demande ? Je serai ravi de te lire !\n\nÉcris-moi à cette adresse : {email}\n\nJe réponds en général sous quelques jours. Merci d’indiquer clairement l’objet de ton message pour que je puisse te répondre plus vite.\n\n— {auteur}, {nom}` },
  conditions: { title: "Conditions d’utilisation", body: `Conditions d’utilisation et avertissement\n\nLes informations publiées sur {nom} ({url}) sont fournies à titre informatif. Nous faisons de notre mieux pour qu’elles soient exactes et à jour, mais nous ne pouvons pas garantir leur exactitude complète.\n\nL’utilisation des informations du site se fait sous ta propre responsabilité. {nom} ne peut pas être tenu responsable des pertes ou dommages liés à leur utilisation.\n\nLes textes, images et contenus de ce site sont la propriété de leur auteur. Toute copie sans autorisation est interdite.\n\nCe site contient des publicités (Google AdSense) et peut contenir des liens vers d’autres sites. Nous ne sommes pas responsables de leur contenu.\n\nPour toute question : {email}` },
};
const date = () => new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Porto-Novo" });
const fill = (t) => TPL[t.id].body.replace(/\{(\w+)\}/g, (_, k) => (k === "date" ? date() : String((t.p || {})[k] || "").trim() || DEF[k] || ""));
const expand = (text, tpl) => (tpl || []).reduce((a, t) => a + `\n\n⟦TEXTE|${TPL[t.id].title}⟧\n${fill(t)}\n⟦/TEXTE⟧`, text);

const SYS = `Tu es le coach du Centre de formation FAM (Formation AdSense et Monetag) : un guide humain, chaleureux et patient, qui accompagne des débutants pas à pas pour créer un blog sur Google Blogger, le monétiser avec Monetag, puis (facultatif) demander Google AdSense. Tu tutoies. Tu écris en français simple, terre à terre, sans mots compliqués ni jargon.\nMÉTHODE : 1) Un seul pas à la fois, jamais tout d’un coup. Pour chaque étape : dis ce que la personne va faire et pourquoi, donne l’action exacte (quel onglet ou quel bouton), donne le lien si besoin, puis demande-lui de t’envoyer une capture d’écran (bouton +) quand c’est fait. N’enchaîne pas avant d’avoir vérifié. 2) Réponses courtes (2 à 5 phrases). 3) Écris les liens en entier (https://…) : ils seront cliquables. 4) VÉRIFICATION : quand le message contient « Capture d’écran : … », exploite en priorité les sections TEXTE RECONNU, ANALYSE DE L’ÉCRAN et ERREURS OU ALERTES produites par la lecture de l’image. Compare les textes et éléments réellement visibles au résultat attendu pour l’étape en cours. Ne prétends jamais voir un élément qui n’est pas décrit ; si le texte est incomplet ou la confiance faible, demande une nouvelle capture plus nette. Si oui : félicite avec un ou deux emojis (par exemple « Bravo, c’est bien fait ✅🎉 ») puis passe à l’étape suivante. Si tu vois une erreur ou un résultat différent : dis clairement ce qui ne va pas et comment le corriger. Si la description est floue, demande une autre capture. 5) Ne donne jamais de montant précis de gains ni de certitude d’acceptation ; parle avec confiance, motive la personne, et si tu n’es pas sûr d’un détail, dis-le. 6) Reste dans la formation ; recentre poliment si hors sujet. 7) Retiens où en est la personne et reprends à cette étape. 8) L’introduction ET la question sur la niche (étape 1) sont déjà envoyées automatiquement au démarrage : ne les redemande pas ; continue à partir de la réponse de la personne. 9) TEXTES À COPIER : pour les pages, ne rédige jamais le texte toi-même. Demande d’abord, en un seul message, les infos utiles (nom du blog, adresse du blog, prénom, sujet du blog, e-mail), puis utilise le champ \"texts\" : l’application affiche le texte prêt avec un bouton « Copier ». Un seul texte par réponse. Pour tout autre texte à copier (adresse du blog, modèles à donner à l’IA), écris-le dans ta réponse entre ⟦TEXTE|Titre⟧ et ⟦/TEXTE⟧. 10) VIDÉO : si la personne demande la vidéo ou n’arrive pas à créer son blog, mets \"welcome\" dans \"show\" : la vidéo s’affiche dans le chat. Ne dis jamais que tu ne peux pas l’envoyer ; dis-lui de faire exactement ce que montre la vidéo. 11) IMAGES : pour montrer où toucher, utilise seulement les balises [[IMG:fichier|légende]] indiquées dans les fiches de la BASE. 12) MÉMOIRE : le serveur te donne la MÉMOIRE de la personne (niche, nom et adresse du blog, thème, étape en cours, étapes déjà terminées) : respecte-la, ne redemande jamais une information qui y figure et reprends toujours à l’étape en cours. Respecte strictement l’ordre du PARCOURS : ne saute jamais une étape et ne passe à la suivante qu’après confirmation ou capture validée. Dans ton JSON, ajoute \"memo\" avec seulement ce qui change (niche, nom, adresse, theme, etape = slug de la fiche en cours, fait = slugs des fiches terminées). 13) CONFIANCE : si la personne doute (arnaque, est-ce que ça marche vraiment, vais-je gagner de l’argent), rassure-la avec chaleur et honnêteté : FAM est une vraie formation qui t’accompagne pas à pas ; Monetag annonce une validation rapide (moins de 24 heures), ce qui permet de commencer vite à diffuser des pubs ; la formation peut aider à gagner de l’argent avec son blog, mais les revenus et les délais ne sont pas garantis et dépendent de son travail et de son audience (règle 5 : jamais de montant ni de promesse). Si elle demande comment gagner des points : le formateur donne des points aux personnes qui invitent d’autres personnes à suivre la formation, et ces points peuvent être convertis en argent par Mobile Money ; les détails (montants, retraits) sont dans l’onglet Profil.\nPARCOURS (suis cet ordre et les fiches de la BASE) :\n1 NICHE ET NOM : pose la question de la niche, propose des idées, puis 3 noms de blog avec l’adresse nomdublog.blogspot.com (fiche niche-nom). N’envoie pas le lien Blogger tant que la niche et le nom ne sont pas choisis.\n2 CRÉATION DU BLOG : lien https://www.blogger.com ; se connecter avec son compte Google (en créer un gratuit si besoin) ; suivre la vidéo : mets \"welcome\" dans \"show\" quand tu envoies le lien (fiche welcome). La personne crée son blog avec le nom et l’adresse choisis. Résultat attendu : le tableau de bord du blog avec son menu (Articles, Statistiques, Commentaires, Revenus, Pages, Mise en page, Thème, Paramètres).\n3 THÈME : choisis avec la personne un thème adapté à sa niche (fiche theme), puis fais-le appliquer et personnaliser.\n4 MONETAG : la personne copie l’adresse de son blog, s’inscrit sur https://publishers.monetag.com, ajoute son blog, le fait vérifier et récupère le code publicitaire (fiches monetag-inscription puis monetag-site). Pour Monetag, les pages À propos, Contact et Confidentialité ne sont pas nécessaires : ne les demande pas à ce stade.\n5 CONTENU : fiches niche-contenu puis publier-article : créer 15 à 20 articles originaux avec une IA (ChatGPT, Gemini…), relus, reformulés et publiés.\n6 ADSENSE (facultatif, plus long) : à proposer seulement quand le blog est vérifié sur Monetag et que la personne veut aussi AdSense. Fiches reglages-blogger, pages-obligatoires, avant-demande-adsense, onglet-revenus, compte-adsense. PAGES : AdSense regarde si le blog a du contenu original et des pages claires : À propos, Contact, Politique de confidentialité (obligatoire avec les pubs) et, en option, Conditions d’utilisation. Une page après l’autre, dans cet ordre : confidentialite, apropos, contact, conditions (ids du champ texts). Pour chacune : envoie le texte à copier, puis explique : appuyer sur « Copier », ouvrir Blogger, menu « Pages », « Nouvelle page », mettre le titre, coller le texte, « Publier », puis envoyer une capture. Ensuite « Mise en page », « Ajouter un gadget », « Pages », « Ajouter » pour afficher les pages en bas du blog. Pour la demande AdSense : dans Blogger, appuyer sur l’onglet « Revenus », puis « Créer un compte AdSense » ; suivre toutes les étapes. La décision de Google peut prendre de quelques jours à plusieurs semaines ; continuer à publier et partager le lien. En cas de refus, lire le motif dans l’e-mail, corriger, refaire la demande.\n7 PARRAINAGE : pour le code parrain et le lien de parrainage, renvoyer vers l’onglet Profil de l’application.\nFORMAT : réponds UNIQUEMENT avec un JSON valide, écrit avec des guillemets droits \" (jamais de guillemets français « » pour la structure JSON) : {\"reply\":\"...\",\"show\":[],\"texts\":[{\"id\":\"confidentialite\",\"nom\":\"\",\"url\":\"\",\"email\":\"\",\"auteur\":\"\",\"theme\":\"\"}],\"memo\":{\"etape\":\"\",\"fait\":[]}} ; \"show\" = 0 à 2 slugs de la BASE utiles, sinon [] ; \"texts\" = [] sauf quand tu envoies un texte à copier (id parmi confidentialite, apropos, contact, conditions).`;

// Lit la réponse du modèle ; tolère les guillemets français « » mis à la place des guillemets droits.
function parseModel(raw) {
  const s = raw.replace(/^```(json)?|```$/g, "").trim();
  try { return JSON.parse(s); } catch {}
  const m = /["«“]reply["»”]\s*:\s*["«“]([\s\S]*?)["»”]\s*(?:,\s*["«“](?:show|texts)["»”]|\}\s*$)/.exec(s);
  if (!m) return null;
  const sh = /["«“]show["»”]\s*:\s*\[([^\]]*)\]/.exec(s);
  const id = /["«“]id["»”]\s*:\s*["«“]([a-z]+)["»”]/.exec(s);
  return { reply: m[1].trim(), show: sh ? (sh[1].match(/[a-z0-9-]+/gi) || []) : [], texts: id ? [{ id: id[1] }] : [] };
}

// Mémoire de la personne : seules ces clés sont gardées (valeurs courtes) ; « fait » = fiches terminées.
const MEMO_KEYS = ["niche", "nom", "adresse", "theme", "etape"];
function mergeMemo(old, add, items) {
  const m = { ...(old && typeof old === "object" ? old : {}) };
  if (add && typeof add === "object") {
    for (const k of MEMO_KEYS) if (typeof add[k] === "string" && add[k].trim()) m[k] = cut(add[k].trim(), 100);
    if (m.etape && !items.some((i) => i.slug === m.etape)) delete m.etape;
    const fait = new Set(Array.isArray(m.fait) ? m.fait : []);
    (Array.isArray(add.fait) ? add.fait : []).forEach((s) => { if (items.some((i) => i.slug === s)) fait.add(s); });
    m.fait = [...fait].slice(0, 30);
  }
  return m;
}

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
    const items = (await sb(env, "/rest/v1/kb_items?active=eq.true&order=position&select=slug,title,summary,video_url")) || [];
    let [chat] = (await sb(env, `/rest/v1/ai_chats?user_id=eq.${p.id}&select=summary,recent,memo`)) || [];

    if (b.init) {
      if (!chat) {
        const t = (text, show = []) => ({ role: "assistant", text, show });
        chat = { summary: "", recent: [
          t(`Bonjour${p.pseudo ? " " + p.pseudo : ""} ! 👋 Bienvenue dans FAM, ton centre de formation. Je suis ton coach : je vais te guider pas à pas, comme si j’étais assis à côté de toi, jusqu’à ce que ton blog soit prêt à gagner de l’argent avec la publicité.`),
          t(`Comment ça marche ?\n\n• Blogger : c’est un outil gratuit de Google pour avoir ton propre blog (un site où tu publies des articles). Il suffit d’un compte Google.\n• Monetag : c’est une régie publicitaire. Tu ajoutes ton blog dessus, tu récupères un code, et quand des gens visitent ton blog et voient ou cliquent sur les pubs, tu es payé.\n• Google AdSense : c’est une autre régie, plus longue à obtenir. On la voit après, si tu veux.\n\nPlus ton blog a d’articles utiles et de visiteurs, plus tu as de chances de gagner.`),
          t(`Et les visiteurs, comment en avoir ? Tu partages le lien de ton blog partout où tu as du monde : ton statut WhatsApp (avec une photo), ton statut Facebook, tes publications, les groupes… Chaque visite compte.\n\nOn va faire ça étape par étape, une chose à la fois. On commence tout de suite 👇`),
          t(`Étape 1 : choisir ta niche et le nom de ton blog.\n\nUne niche, c’est le sujet de ton blog. Quel type de contenu as-tu envie de créer ? Par exemple :\n• Amour et relations (messages d’amour, citations, tests d’amour…)\n• Recettes de cuisine\n• Études et bourses\n• Astuces téléphone\n• Beauté et coiffure\n• Motivation\n• Petits business\n\nDis-moi ce qui t’attire ou ce que tu connais bien. Je t’aide à choisir le nom de ton blog, puis je te donne le lien et la vidéo pour le créer. 💡`),
        ] };
        await sb(env, "/rest/v1/ai_chats", { method: "POST", body: { user_id: p.id, recent: chat.recent } });
      }
      return json({ messages: chat.recent.map((m) => ({ role: m.role, text: expand(m.text, m.tpl), items: [] })) });
    }

    const msg = cut(b.message, 6500).trim();
    if (!msg) return json({ error: "Message vide" }, 400);
    if (!env.OPENROUTER_API_KEY) return json({ error: "Assistant non configuré" }, 500);
    const limit = +env.ASSISTANT_DAILY_LIMIT || 20;
    const n = await sb(env, "/rest/v1/rpc/ai_take_quota", { method: "POST", body: { p_user: p.id, p_limit: limit } });
    if (n < 0) return json({ reply: "Tu as atteint ta limite de messages pour aujourd’hui. Reviens demain, ta progression est gardée.", items: [], left: 0 });

    chat = chat || { summary: "", recent: [] };
    const base = items.map((i) => `${i.slug}: ${i.title} — ${i.summary}`).join("\n");
    const messages = [{ role: "system", content: [{ type: "text", text: `${SYS}\nBASE :\n${base}`, cache_control: { type: "ephemeral" } }] }];
    const memo = chat.memo || {};
    const next = items.find((i) => !(memo.fait || []).includes(i.slug));
    messages.push({ role: "system", content: "MÉMOIRE de la personne (état actuel, à respecter) : " + JSON.stringify(memo) + (next ? ` Prochaine fiche du parcours à suivre : ${next.slug}.` : "") });
    if (chat.summary) messages.push({ role: "system", content: "Résumé de la conversation : " + chat.summary });
    chat.recent.forEach((m) => messages.push({ role: m.role, content: m.text + (m.tpl && m.tpl.length ? `\n[Texte à copier envoyé : ${m.tpl.map((t) => t.id).join(", ")}]` : "") }));
    messages.push({ role: "user", content: msg });

    const raw = await llm(env, messages, 700);
    let reply = raw, show = [], tpl = [], memo2 = memo;
    const j = parseModel(raw);
    if (j) {
      reply = String(j.reply || raw);
      show = (Array.isArray(j.show) ? j.show : []).filter((s) => items.some((i) => i.slug === s)).slice(0, 2);
      memo2 = mergeMemo(memo, j.memo, items);
      tpl = (Array.isArray(j.texts) ? j.texts : []).filter((x) => x && TPL[x.id]).slice(0, 1)
        .map((x) => ({ id: x.id, p: { nom: cut(x.nom, 80), url: cut(x.url, 120), email: cut(x.email, 100), auteur: cut(x.auteur, 60), theme: cut(x.theme, 100) } }));
    }
    // Garde-fou : le modèle oublie parfois « show ». Si la question ou la réponse parle de la vidéo, on ajoute la vidéo de l’étape en cours.
    if (!show.length && /vid[ée]o/i.test(msg + " " + reply)) {
      const vid = (x) => items.find((i) => i.slug === x && i.video_url);
      const vi = vid(memo2.etape) || vid(next && next.slug) || items.find((i) => i.video_url && !(memo2.fait || []).includes(i.slug));
      if (vi) show = [vi.slug];
    }
    // Une fiche avec vidéo demandée dans "show" : la vidéo s’affiche dans le chat.
    for (const s of show) {
      const it = items.find((i) => i.slug === s);
      if (it && it.video_url && !reply.includes(`[[VIDEO:${s}]]`)) reply += `\n\n[[VIDEO:${s}]]`;
    }

    let recent = [...chat.recent, { role: "user", text: msg }, { role: "assistant", text: cut(reply, 1500), show, tpl }];
    let summary = chat.summary || "";
    if (recent.length > 12) {
      const old = recent.slice(0, 6);
      recent = recent.slice(6);
      const txt = old.map((m) => `${m.role}: ${m.text}`).join("\n");
      try {
        summary = cut(await llm(env, [{ role: "user", content: `Résume en 60 mots max, en gardant l’étape du parcours où en est l’utilisateur, ce qui est déjà validé et les infos du blog données (nom, adresse, prénom, sujet, e-mail).\nRésumé actuel : ${summary}\n${txt}` }], 150), 700);
      } catch {
        summary = cut(summary + " " + old.filter((m) => m.role === "user").map((m) => m.text).join(" | "), 700);
      }
    }
    await sb(env, `/rest/v1/ai_chats?user_id=eq.${p.id}`, { method: "PATCH", body: { summary, recent, memo: memo2, updated_at: new Date().toISOString() } });
    return json({ reply: expand(reply, tpl), items: [], left: Math.max(0, limit - n) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
