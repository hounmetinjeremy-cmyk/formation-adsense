// Connexion Google obligatoire, paiement obligatoire pour le centre, boutons Déconnexion et Retour, ajouts au chat du centre,
// et protection des fonctions serveur (le compte Google doit correspondre au profil utilisé).
// Les pages index.html et centre.html ne sont pas modifiées : les ajouts sont faits à l’envoi.
// Pour tout désactiver : supprimer ce fichier.
import { readSession } from "./_session.js";
import { json, clean, sb } from "./_lib.js";

const INDEX = ["/", "/index.html"];
const CENTRE = ["/centre", "/centre.html"];
// Fonctions réservées au titulaire du profil (connecté avec le bon compte Google).
const OWNED = ["/api/assistant", "/api/describe", "/api/video", "/api/react", "/api/wallet"];

const BACK = '<a class="ico" href="/" aria-label="Retour" style="text-decoration:none"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></a>';
const LOGOUT = '<div class="card"><h2>Compte</h2><button class="btn o" id="fa-logout">Se déconnecter</button></div>';
const SCRIPT = '<script>document.getElementById("fa-logout").onclick=function(){fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({logout:true})}).finally(function(){location.href="/connexion.html?out=1"})};if(/[?&]needpay=1/.test(location.search)){S.paid=false;save();render();go("formation")}</script>';
// Liens cliquables, vidéo, textes à copier et réactions emoji dans le chat (voir centre-extras.js).
const EXTRAS = '<script src="/centre-extras.js" defer></script>';

const bodyOf = async (request) => { try { return await request.clone().json(); } catch { return {}; } };

export async function onRequest({ request, env, next }) {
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
  if (p === "/api/pay" && request.method === "POST") {
    const s = await readSession(env, request);
    if (!s) return json({ error: "Connecte-toi avec Google d’abord" }, 401);
    try {
      const mine = (await sb(env, `/rest/v1/profiles?google_sub=eq.${encodeURIComponent(s.sub)}&select=id`)) || [];
      if (mine.length) {
        const since = new Date(Date.now() - 3600e3).toISOString();
        const rows = (await sb(env, `/rest/v1/payments?user_id=in.(${mine.map((x) => x.id).join(",")})&created_at=gte.${encodeURIComponent(since)}&select=id`)) || [];
        if (rows.length >= 5) return json({ error: "Trop d’essais. Réessaie dans une heure." }, 429);
      }
    } catch {}
    let code = "";
    try { code = clean((await bodyOf(request)).code); } catch {}
    if (code) {
      try {
        const [pr] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=id,google_sub`)) || [];
        if (pr && pr.google_sub && pr.google_sub !== s.sub) {
          return json({ error: "Cet appareil est déjà lié à un autre compte Google. Utilise un autre appareil ou efface les données du site." }, 409);
        }
      } catch {}
    }
    const r = await next();
    if (r.ok && code) {
      try { await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&google_sub=is.null`, { method: "PATCH", body: { google_sub: s.sub, google_email: s.email } }); } catch {}
    }
    return r;
  }

  const isIndex = INDEX.includes(p);
  const isCentre = CENTRE.includes(p);
  if (!isIndex && !isCentre) return next();

  const s = await readSession(env, request);
  if (!s) return Response.redirect(url.origin + "/connexion.html?next=" + encodeURIComponent(p + url.search), 302);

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
  const rw = new HTMLRewriter();
  if (isIndex) {
    rw.on("section#profil", { element(e) { e.append(LOGOUT, { html: true }); } })
      .on("body", { element(e) { e.append(SCRIPT, { html: true }); } });
  } else {
    rw.on("header", { element(e) { e.prepend(BACK, { html: true }); } })
      .on("body", { element(e) { e.append(EXTRAS, { html: true }); } });
  }
  return rw.transform(r);
}
