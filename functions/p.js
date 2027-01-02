// /p : « Ma boutique » (vendeur connecté). /p?id=… : page publique d’un produit, à partager.
import { readSession } from "./_session.js";
import { sb } from "./_lib.js";

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const COLS = "id,google_sub,author,title,price,link,image,video_id,sale_price";

const page = (head, body) => new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style>*{box-sizing:border-box}body{font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:12px 12px 100px;background:#F1F5F9;color:#0F172A}.c{background:#fff;border-radius:16px;padding:14px;margin:10px 0}img,iframe{width:100%;border:0;border-radius:12px}iframe{aspect-ratio:9/16}input,select,button,.b{display:block;width:100%;padding:13px;margin:6px 0;border-radius:12px;border:1px solid #CBD5E1;font-size:1rem}button,.b{background:#16A34A;color:#fff;border:0;font-weight:700;text-align:center;text-decoration:none}a{color:#15803D}</style></head><body>${body}</body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

const media = (p) => (p.image ? `<img src="${esc(p.image)}" alt="">` : "") + (p.video_id ? `<iframe src="https://www.tiktok.com/player/v1/${esc(p.video_id)}" allow="fullscreen"></iframe>` : "");

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || url.searchParams.get("img");
  if (id) {
    if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Introuvable", { status: 404 });
    const [p] = await sb(env, `/rest/v1/posts?id=eq.${id}&select=${COLS}`);
    if (!p) return new Response("Produit introuvable", { status: 404 });
    if (url.searchParams.has("img")) {
      if (!p.image) return new Response("", { status: 404 });
      return new Response(Uint8Array.from(atob(p.image.split(",")[1]), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg" } });
    }
    const others = await sb(env, `/rest/v1/posts?google_sub=eq.${encodeURIComponent(p.google_sub)}&id=neq.${id}&select=id,title&limit=5`);
    const buy = p.sale_price ? `<form id="f"><b>${p.sale_price} FCFA</b><select id="op"><option value="bj|mtn_open">Bénin · MTN</option><option value="bj|moov">Bénin · Moov</option><option value="bj|sbin">Bénin · Celtiis</option><option value="tg|moov_tg">Togo · Moov</option><option value="tg|togocel">Togo · Togocom</option><option value="ci|mtn_ci">Côte d’Ivoire · MTN</option></select><input id="ph" type="tel" placeholder="Numéro Mobile Money" required><button>Acheter</button></form><p id="m"></p>` : p.link ? `<a class="b" href="${esc(p.link)}">Rejoindre le groupe</a>` : "";
    const script = p.sale_price ? `<script>const $=(i)=>document.getElementById(i);let n=0;
async function follow(t){const d=await fetch("/api/vente?t="+t).then((r)=>r.json()).catch(()=>({}));
if(d.link){$("m").innerHTML="";const a=document.createElement("a");a.className="b";a.href=d.link;a.textContent="Ouvrir mon achat";$("m").append(a);$("f").hidden=true;return}
if(d.status==="failed"){$("m").textContent="Paiement refusé.";return}
$("m").textContent="Valide le paiement sur ton téléphone. Garde cette page.";if(++n<60)setTimeout(()=>follow(t),5000)}
$("f").onsubmit=async(e)=>{e.preventDefault();const [country,operator]=$("op").value.split("|");
const r=await fetch("/api/vente",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"buy",id:"${id}",country,operator,phone:$("ph").value})});const d=await r.json();
if(!r.ok){$("m").textContent=d.error;return}history.replaceState(null,"","/p?id=${id}&t="+d.token);n=0;follow(d.token)};
const t=new URLSearchParams(location.search).get("t");if(t)follow(t);</script>` : "";
    const head = `<title>${esc(p.title)}</title><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="Boutique de ${esc(p.author)} sur FamZone">${p.image ? `<meta property="og:image" content="${url.origin}/p?img=${id}">` : ""}`;
    const more = others.length ? `<div class="c"><b>Autres produits</b>${others.map((o) => `<p><a href="/p?id=${o.id}">${esc(o.title)}</a></p>`).join("")}</div>` : "";
    return page(head, `<a href="/">FamZone</a><div class="c">${media(p)}<b>${esc(p.author)}</b><p>${esc(p.title)}</p><p>${esc(p.price)}</p>${buy}</div>${more}${script}`);
  }

  const s = await readSession(env, request);
  if (!s) return Response.redirect(url.origin + "/connexion.html?next=/p", 302);
  const mine = await sb(env, `/rest/v1/posts?google_sub=eq.${encodeURIComponent(s.sub)}&select=${COLS},secret_link&order=created_at.desc`);
  const items = mine.map((p) => `<div class="c"><b>${esc(p.title)}</b><input readonly value="${url.origin}/p?id=${p.id}"><button data-copy="${url.origin}/p?id=${p.id}">Copier le lien</button>
<form data-id="${p.id}"><input name="price" type="number" min="200" placeholder="Prix de vente en FCFA" value="${p.sale_price || ""}" required><input name="link" type="url" placeholder="Lien à remettre après paiement" value="${esc(p.secret_link)}" required><button>${p.sale_price ? "Modifier la vente" : "Activer le paiement"}</button></form></div>`).join("");
  return page("<title>Ma boutique</title>", `<h2>Ma boutique</h2><div class="c"><p id="sum">…</p><input id="num" type="tel" placeholder="Numéro Mobile Money"><button id="wd">Demander un retrait</button><p id="m"></p></div>${items || '<p>Publie d’abord un produit avec le bouton +.</p>'}
<script>const $=(i)=>document.getElementById(i);
async function send(body){const r=await fetch("/api/vente",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json();alert(r.ok?"Enregistré":d.error);if(r.ok)location.reload()}
fetch("/api/vente").then((r)=>r.json()).then((d)=>{$("sum").textContent="Ventes : "+d.count+" · Solde : "+d.balance+" FCFA · Retrait en attente : "+d.waiting+" FCFA"});
$("wd").onclick=()=>send({action:"withdraw",number:$("num").value});
document.querySelectorAll("[data-copy]").forEach((b)=>b.onclick=()=>navigator.clipboard.writeText(b.dataset.copy).then(()=>{b.textContent="Lien copié"}));
document.querySelectorAll("form").forEach((f)=>f.onsubmit=(e)=>{e.preventDefault();send({action:"activate",id:f.dataset.id,price:f.price.value,link:f.link.value})});</script><script src="/nav.js"></script>`);
}
