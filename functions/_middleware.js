// Ajoute le script de l’assistant IA à la page d’accueil (sans toucher index.html).
export async function onRequest({ next }) {
  const r = await next();
  if (!(r.headers.get("content-type") || "").includes("text/html")) return r;
  return new HTMLRewriter().on("body", { element(e) { e.append('<script src="/assistant.js" defer></script>', { html: true }); } }).transform(r);
}
