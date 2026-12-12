// Connexion Google obligatoire, paiement obligatoire pour le centre, boutons Déconnexion et Retour, ajouts au chat du centre,
// protection des fonctions serveur (le compte Google doit correspondre au profil utilisé),
// compte connecté affiché dans Profil, un profil (code parrain + secret) par compte Google, même sur le même téléphone,
// page d’accueil publique (référencement Google) à la racine pour les visiteurs non connectés, nom « FamZone » affiché dans l’application,
// et accès gratuit pour les comptes listés dans FREE_ACCESS_EMAILS (voir api/free.js).
// Les pages index.html et centre.html ne sont pas modifiées : les ajouts sont faits à l’envoi.
// Pour tout désactiver : supprimer ce fichier.
import { readSession } from "./_session.js";
import { json, clean, sb } from "./_lib.js";

const INDEX = ["/", "/index.html"];
const CENTRE = ["/centre", "/centre.html"];
const APP_NAME = "FamZone";
// Fonctions réservées au titulaire du profil (connecté avec le bon compte Google).
const OWNED = ["/api/assistant", "/api/describe", "/api/video", "/api/react", "/api/wallet"];

const BACK = '<a class="ico" href="/" aria-label="Retour" style="text-decoration:none"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></a>';
const esc = (t) => String(t || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const accountCard = (s) => `<div class="card"><h2>Compte connecté</h2><p style="margin:6px 0 2px;font-weight:700">${esc(s.name || s.email)}</p><p style="margin:0 0 12px;color:#64748B;font-size:.9rem;word-break:break-all">${esc(s.email)}</p><button class="btn o" id="fa-logout">Se déconnecter</button></div>`;
// Déconnexion ; redirection si le paiement manque ; une fois payé, on cache le montant à payer (« Ton accès est activé ») ;
// accès gratuit pour les comptes autorisés (appel à /api/free, ignoré pour les autres).
// Les derniers scripts : pay-extras.js (paiement par virement bancaire au Nigeria) et cancel-extras.js (annulation d'un paiement).
const SCRIPT = '<script>document.getElementById("fa-logout").onclick=function(){fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({logout:true})}).finally(function(){location.href="/connexion.html?out=1"})};(function(){var r0=render;render=function(){r0();var a=document.querySelector("#pay .amt"),h=document.querySelector("#pay h2");if(a)a.style.display=S.paid?"none":"";if(h)h.textContent=S.paid?"Ton accès est activé ✅":"Accès à la formation"}})();if(/[?&]needpay=1/.test(location.search)){S.paid=false;save();go("formation")}render();if(!S.paid){post("/api/free",{code:S.code,secret:S.secret,pseudo:S.pseudo}).then(function(r){if(r&&r.status==="approved"){S.paid=true;save();render();loadWallet()}}).catch(function(){})}</script><script src="/pay-extras.js"></script><script src="/cancel-extras.js"></script>';
// Liens cliquables, vidéo, textes à copier et réactions emoji dans le chat (voir centre-extras.js).
const EXTRAS = '<script src="/centre-extras.js" defer></script>';

// Un profil par compte Google : l’état de l’application (code parrain, secret, paiement) est rangé par compte.
const stateScript = (sub) => '<script>(function(){try{var SUB=' + JSON.stringify(String(sub)).replace(/</g, "\\u003c") + ',K="fa_state_v1",M="fa_states",O="fa_owner",map=JSON.parse(localStorage.getItem(M)||"{}"),owner=localStorage.getItem(O),cur=localStorage.getItem(K);if(cur){map[owner||SUB]=cur}if(map[SUB]){localStorage.setItem(K,map[SUB])}else{localStorage.removeItem(K)}localStorage.setItem(O,SUB);localStorage.setItem(M,JSON.stringify(map))}catch(e){}})();</script>';

const bodyOf = async (request) => { try { return await request.clone().json(); } catch { return {}; } };

// Page d’accueil publique : même contenu que connexion.html, servi avec le code 200 à l’adresse de la racine (pour Google).
async function landing(env, url) {
  let r = await env.ASSETS.fetch(new URL("/connexion", url.origin));
  if (r.status >= 300 && r.status < 400 && r.headers.get("location")) r = await env.ASSETS.fetch(new URL(r.headers.get("location"), url.origin));
  const h = new Headers(r.headers);
  h.set("Cache-Control", "private, max-age=0, must-revalidate");
  h.set("Vary", "Cookie");
  return new Response(r.body, { status: 200, headers: h });
}

export async function onRequest({ request, env, next, waitUntil }) {
  const url = new URL(request.url);
  const p = url.pathname;

  // Fonctions liées à un profil : il faut être connecté ET que le profil appartienne à ce compte Google.
  // (Le code parrain est public : il ne suffit jamais à lui seul.)
  if (request.method === "POST" && OWNED.includes(p)) {
    const s = await readSession(env, request);
    if (!s) return json({ error: "Connecte-toi avec Google d’abord" }, 401);
    const b = await bodyOf(request);
    const code = clean(b.code);
    if (code) {
      try {
        const [pr] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=google_sub`)) || [];
        const strict = p !== "/api/wallet" || b.action === "withdraw";
        if (pr && (strict ? pr.google_sub !== s.sub : pr.google_sub && pr.google_sub !== s.sub)) return json({ error: "Accès refusé" }, 403);
      } catch { return json({ error: "Erreur serveur" }, 500); }
    }
    return next();
  }

  // Paiement : réservé aux connectés ; le profil est lié au compte Google qui paie ; 5 essais par heure et par compte.
  // Les deux vérifications se font en même temps, et le lien profil/compte est enregistré après la réponse (la demande
  // Mobile Money part plus vite : le client n'attend plus ces opérations).
  if (p === "/api/pay" && request.method === "POST") {
    const s = await readSession(env, request);
    if (!s) return json({ error: "Connecte-toi avec Google d’abord" }, 401);
    let code = "";
    try { code = clean((await bodyOf(request)).code); } catch {}
    const [tooMany, otherOwner] = await Promise.all([
      sb(env, "/rest/v1/rpc/pay_attempts", { method: "POST", body: { p_sub: s.sub } }).then((n) => Number(n) >= 5).catch(() => false),
      code
        ? sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=google_sub`).then(([pr]) => !!(pr && pr.google_sub && pr.google_sub !== s.sub)).catch(() => false)
        : Promise.resolve(false),
    ]);
    if (tooMany) return json({ error: "Trop d’essais. Réessaie dans une heure." }, 429);
    if (otherOwner) return json({ error: "Ce profil appartient à un autre compte Google. Recharge la page, puis réessaie." }, 409);
    const r = await next();
    if (r.ok && code) {
      const link = sb(env, `/rest/v1/profiles?ref_code=eq.${code}&google_sub=is.null`, { method: "PATCH", body: { google_sub: s.sub, google_email: s.email } }).catch(() => {});
      if (typeof waitUntil === "function") waitUntil(link); else await link;
    }
    return r;
  }

  const isIndex = INDEX.includes(p);
  const isCentre = CENTRE.includes(p);
  if (!isIndex && !isCentre) return next();

  const s = await readSession(env, request);
  if (!s) {
    // Visiteur non connecté : la racine montre la page d’accueil (visible par Google), le centre renvoie vers la connexion.
    if (isIndex && request.method === "GET") return landing(env, url);
    return Response.redirect(url.origin + "/connexion.html?next=" + encodeURIComponent(p + url.search), 302);
  }

  // Centre de formation : il faut avoir payé avec ce compte Google.
  if (isCentre) {
    let paid = false;
    try {
      const rows = await sb(env, `/rest/v1/profiles?google_sub=eq.${encodeURIComponent(s.sub)}&paid=is.true&select=id&limit=1`);
      paid = !!(rows && rows.length);
    } catch {}
    if (!paid) return Response.redirect(url.origin + "/?needpay=1", 302);
  }

  const r = await next();
  if (!(r.headers.get("content-type") || "").includes("text/html")) return r;
  const rw = new HTMLRewriter().on("head", { element(e) { e.prepend(stateScript(s.sub), { html: true }); } });
  if (isIndex) {
    rw.on("title", { element(e) { e.setInnerContent(APP_NAME + " : transforme tes statuts et ta bio en revenus AdSense"); } })
      .on("header#top .brand", { element(e) { e.setInnerContent(APP_NAME); } })
      .on("section#profil", { element(e) { e.prepend(accountCard(s), { html: true }); } })
      .on("body", { element(e) { e.append(SCRIPT, { html: true }); } });
  } else {
    rw.on("header", { element(e) { e.prepend(BACK, { html: true }); } })
      .on("body", { element(e) { e.append(EXTRAS, { html: true }); } });
  }
  return rw.transform(r);
}
