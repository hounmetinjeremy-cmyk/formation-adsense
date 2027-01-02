// Ajoute la barre d’onglets commune (nav.js) à la page.
export async function onRequest({ next }) {
  const r = await next();
  if (!(r.headers.get("content-type") || "").includes("text/html")) return r;
  return new HTMLRewriter().on("body", { element(e) { e.append('<script src="/nav.js"></script>', { html: true }); } }).transform(r);
}
