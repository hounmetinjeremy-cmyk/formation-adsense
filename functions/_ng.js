// Nigeria : conversion FCFA -> naira (NGN) et virement bancaire (Bank Transfer) FeexPay.
// Le client recoit un compte bancaire temporaire (affiche sur le site) et vire le montant exact.
import { isSandbox } from "./_lib.js";

const base = (env) => (isSandbox(env) ? "https://sandbox-api.feexpay.me" : "https://api-v2.feexpay.me");

let cache = { at: 0, rate: 0 };

// Nairas pour 1 FCFA (XOF) : taux du jour (garde 1 h) ; sinon la variable NGN_PER_XOF ; sinon erreur claire.
export async function ngnPerXof(env) {
  if (cache.rate && Date.now() - cache.at < 3600e3) return cache.rate;
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/XOF");
    const d = await r.json();
    const x = Number(d && d.rates && d.rates.NGN);
    if (r.ok && x > 0.1 && x < 20) { cache = { at: Date.now(), rate: x }; return x; }
  } catch {}
  const f = Number(env.NGN_PER_XOF);
  if (f > 0) return f;
  if (cache.rate) return cache.rate;
  throw new Error("Taux de change indisponible, reessaie dans un instant");
}

// Montant en nairas (entier, arrondi aux 10 NGN superieurs, minimum 100 NGN).
export async function ngnAmount(env, xof) {
  const rate = await ngnPerXof(env);
  return Math.max(100, Math.ceil((Number(xof) * rate) / 10) * 10);
}

// Cree le compte temporaire. Renvoie { reference, amount_expected, bank: { name, number, holder, expires_at } }.
export async function feexBankTransfer(env, { amount, description, callbackInfo }) {
  const res = await fetch(`${base(env)}/api/transactions/public/requesttopay/bank_transfer_ng`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.FEEXPAY_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({
      amount: Math.round(amount),
      shop: env.FEEXPAY_SHOP_ID,
      description: String(description || "Formation").slice(0, 40),
      first_name: "Client",
      last_name: "Formation",
      callback_info: String(callbackInfo || "").slice(0, 40),
    }),
  });
  const text = await res.text();
  let d = {};
  try { d = text.trim() ? JSON.parse(text) : {}; } catch {}
  if (!res.ok) throw new Error(d.message || d.error || `FeexPay [${res.status}] ${text.trim().slice(0, 200)}`);
  if (String(d.status || "").toUpperCase() === "FAILED") throw new Error(d.reason || d.message || "Paiement refuse");
  const b = d.bank_account;
  if (!d.reference || !b || !b.account_number) throw new Error("Compte bancaire introuvable");
  return {
    reference: String(d.reference),
    amount_expected: Number(d.amount_expected || amount),
    bank: { name: String(b.bank_name || ""), number: String(b.account_number), holder: String(b.account_name || ""), expires_at: b.expires_at || null },
  };
}
