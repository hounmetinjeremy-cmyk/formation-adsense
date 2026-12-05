// Oblige à se connecter avec Google avant d’ouvrir l’application.
// Ajoute un petit contrôle en haut des pages, sans modifier les fichiers eux-mêmes. Pour le retirer : supprimer ce fichier.
const GATED = ["/", "/index.html", "/centre", "/centre.html"];
const GATE = '<script>(function(){try{var s=JSON.parse(localStorage.getItem("sb-iamszhdzkhfrqvvlxjlx-auth-token")||"null");if(s&&s.refresh_token)return}catch(e){}location.replace("/connexion.html?next="+encodeURIComponent(location.pathname+location.search))})();</script>';

export async function onRequest({ request, next }) {
  const r = await next();
  const path = new URL(request.url).pathname;
  if (!GATED.includes(path) || !(r.headers.get("content-type") || "").includes("text/html")) return r;
  return new HTMLRewriter().on("head", { element(e) { e.prepend(GATE, { html: true }); } }).transform(r);
}
