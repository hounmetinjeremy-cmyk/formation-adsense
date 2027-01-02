// Vente de produits numériques : le lien n’est remis qu’après paiement confirmé. Commission : 10 %.
import { readSession } from "../_session.js";
import { json, sb, feexPush, feexStatus } from "../_lib.js";

const S = "/rest/v1/sales";
const W = "/rest/v1/sales_withdrawals";
const enc = encodeURIComponent;

async function check(env, sale) {
  if (sale.status !== "pending") return sale.status;
  const s = await feexStatus(env, sale.provider_ref);
  const status = s.status === "SUCCESSFUL" && (s.amount == null || s.amount >= sale.charged) ? "approved" : s.status === "FAILED" ? "failed" : "pending";
  if (status !== "pending") await sb(env, `${S}?id=eq.${sale.id}&status=eq.pending`, { method: "PATCH", body: { status } });
  return status;
}

async function balance(env, sub) {
  const pending = await sb(env, `${S}?seller_sub=eq.${sub}&status=eq.pending&select=*&order=created_at.desc&limit=5`);
  for (const p of pending) await check(env, p);
  const sales = await sb(env, `${S}?seller_sub=eq.${sub}&status=eq.approved&select=net&limit=1000`);
  const outs = await sb(env, `${W}?seller_sub=eq.${sub}&status=neq.rejected&select=amount,status`);
  const sum = (rows, k) => rows.reduce((t, r) => t + r[k], 0);
  return { count: sales.length, balance: sum(sales, "net") - sum(outs, "amount"), waiting: sum(outs.filter((o) => o.status === "pending"), "amount") };
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  try {
    if (request.method === "GET") {
      const t = url.searchParams.get("t");
      if (t) {
        const [sale] = await sb(env, `${S}?token=eq.${enc(t)}&select=*`);
        if (!sale) return json({ error: "Achat introuvable" }, 404);
        const status = await check(env, sale);
        return json({ status, link: status === "approved" ? sale.delivery : null });
      }
      const s = await readSession(env, request);
      if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
      return json(await balance(env, enc(s.sub)));
    }
    if (request.method !== "POST" || !(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "Demande invalide" }, 400);
    const b = await request.json().catch(() => ({}));

    if (b.action === "buy") {
      const [p] = await sb(env, `/rest/v1/posts?id=eq.${enc(String(b.id))}&select=id,google_sub,sale_price,secret_link`);
      if (!p || !p.sale_price || !p.secret_link) return json({ error: "Produit non disponible" }, 404);
      const phone = String(b.phone || "").replace(/\D/g, "");
      const recent = await sb(env, `${S}?phone=eq.${enc(phone)}&created_at=gt.${new Date(Date.now() - 3600000).toISOString()}&select=id`);
      if (recent.length >= 5) return json({ error: "Trop d’essais. Réessaie dans une heure." }, 429);
      const charged = Math.round(p.sale_price / 1.017);
      const reference = await feexPush(env, { amount: charged, phone, country: String(b.country), operator: String(b.operator), description: "Achat FamZone", callbackInfo: "VENTE" });
      const [sale] = await sb(env, S, { method: "POST", prefer: "return=representation", body: { post_id: p.id, seller_sub: p.google_sub, phone, price: p.sale_price, charged, net: Math.floor(p.sale_price * 0.9), delivery: p.secret_link, provider_ref: reference } });
      return json({ token: sale.token });
    }

    const s = await readSession(env, request);
    if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
    const sub = enc(s.sub);
    if (b.action === "activate") {
      const price = Math.round(Number(b.price));
      const link = String(b.link || "").trim();
      if (!(price >= 200 && price <= 500000)) return json({ error: "Prix entre 200 et 500 000 FCFA" }, 400);
      if (!/^https:\/\/\S+$/.test(link)) return json({ error: "Le lien doit commencer par https://" }, 400);
      await sb(env, `/rest/v1/posts?id=eq.${enc(String(b.id))}&google_sub=eq.${sub}`, { method: "PATCH", body: { sale_price: price, secret_link: link } });
      return json({ ok: true });
    }
    if (b.action === "withdraw") {
      const number = String(b.number || "").replace(/[^\d+]/g, "");
      const { balance: amount } = await balance(env, sub);
      if (number.length < 8 || amount < 500) return json({ error: "Numéro requis et solde d’au moins 500 FCFA" }, 400);
      try { await sb(env, W, { method: "POST", body: { seller_sub: s.sub, amount, number } }); }
      catch { return json({ error: "Un retrait est déjà en attente" }, 409); }
      return json({ ok: true });
    }
    return json({ error: "Demande invalide" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
