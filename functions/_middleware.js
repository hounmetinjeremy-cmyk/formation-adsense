// Connexion Google obligatoire, paiement obligatoire pour le centre, boutons Déconnexion et Retour, liens cliquables dans le chat.
// Les pages index.html et centre.html ne sont pas modifiées : les ajouts sont faits à l’envoi.
// Pour tout désactiver : supprimer ce fichier.
import { readSession } from "./_session.js";
import { json, clean, sb } from "./_lib.js";

const INDEX = ["/", "/index.html"];
const CENTRE = ["/centre", "/centre.html"];

const BACK = '<a class="ico" href="/" aria-label="Retour" style="text-decoration:none"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></a>';
const LOGOUT = '<div class="card"><h2>Compte</h2><button class="btn o" id="fa-logout">Se déconnecter</button></div>';
const SCRIPT = '<script>document.getElementById("fa-logout").onclick=function(){fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({logout:true})}).finally(function(){location.href="/connexion.html?out=1"})};if(/[?&]needpay=1/.test(location.search)){S.paid=false;save();render();go("formation")}</script>';
// Rend cliquables les adresses https:// écrites par le coach dans le chat.
const LINKS = '<script>(function(){var f=document.getElementById("feed");if(!f)return;var re=/(https?:\\/\\/[^\\s<)]*[^\\s<).,;:!?])/g;function lk(n){if(n.nodeType===3){var t=n.nodeValue,m,i=0,fr=document.createDocumentFragment();re.lastIndex=0;if(!re.test(t))return;re.lastIndex=0;while((m=re.exec(t))){fr.appendChild(document.createTextNode(t.slice(i,m.index)));var a=document.createElement("a");a.href=m[1];a.textContent=m[1].replace(/^https?:\\/\\//,"");a.target="_blank";a.rel="noopener";a.style.cssText="color:#2563EB;font-weight:600;text-decoration:underline;word-break:break-all";fr.appendChild(a);i=m.index+m[0].length}fr.appendChild(document.createTextNode(t.slice(i)));n.parentNode.replaceChild(fr,n)}else if(n.nodeType===1&&n.tagName!=="A"){Array.prototype.slice.call(n.childNodes).forEach(lk)}}new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1&&n.classList.contains("a"))lk(n)})})}).observe(f,{childList:true});Array.prototype.forEach.call(f.querySelectorAll(".msg.a"),lk)})();</script>';

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const p = url.pathname;

  // Paiement : réservé aux connectés ; le profil est lié au compte Google qui paie.
  if (p === "/api/pay" && request.method === "POST") {
    const s = await readSession(env, request);
    if (!s) return json({ error: "Connecte-toi avec Google d’abord" }, 401);
    let code = "";
    try { code = clean((await request.clone().json()).code); } catch {}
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
      .on("body", { element(e) { e.append(LINKS, { html: true }); } });
  }
  return rw.transform(r);
}
