// Ajoute à la page : la barre d’onglets (nav.js), l’accès à la boutique et un bouton par annonce.
const SHOP = `<script>
var p = document.getElementById("profile");
if (p) {
  var a = document.createElement("a");
  a.href = "/p"; a.className = "btn"; a.textContent = "Ma boutique : liens et ventes";
  p.appendChild(a);
  var base = window.card;
  window.card = function (post) {
    var c = base(post), l = document.createElement("a");
    l.href = "/p?id=" + post.id; l.className = "btn"; l.textContent = "Voir, acheter ou partager";
    c.appendChild(l);
    return c;
  };
}
</script>`;

export async function onRequest({ next }) {
  const r = await next();
  if (!(r.headers.get("content-type") || "").includes("text/html")) return r;
  return new HTMLRewriter().on("body", { element(e) { e.append('<script src="/nav.js"></script>' + SHOP, { html: true }); } }).transform(r);
}
