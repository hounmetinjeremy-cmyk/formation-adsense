// Ajoute la barre d’onglets commune (nav.js) à la page, et l’accès à la boutique dans le profil de /app.
const SHOP = '<script>var p=document.getElementById("profile");if(p){var a=document.createElement("a");a.href="/p";a.className="btn";a.textContent="Ma boutique : liens et ventes";p.appendChild(a)}</script>';

export async function onRequest({ next }) {
  const r = await next();
  if (!(r.headers.get("content-type") || "").includes("text/html")) return r;
  return new HTMLRewriter().on("body", { element(e) { e.append('<script src="/nav.js"></script>' + SHOP, { html: true }); } }).transform(r);
}
