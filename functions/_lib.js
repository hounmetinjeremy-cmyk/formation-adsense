// Utilitaires communs (paiement Feexpay + Supabase). Secrets Cloudflare Pages :
// FEEXPAY_API_KEY, FEEXPAY_SHOP_ID, FEEXPAY_MODE (sandbox | live), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
export const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const clean = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

export const configured = (env) =>
  ["FEEXPAY_API_KEY", "FEEXPAY_SHOP_ID", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].every((k) => env[k]);

export const isSandbox = (env) => env.FEEXPAY_MODE !== "live";
const feexBase = (env) => (isSandbox(env) ? "https://sandbox-api.feexpay.me" : "https://api-v2.feexpay.me");

// Memes pays et operateurs que MeGo Shop (nom envoye par l'application -> canal FeexPay).
const COUNTRIES = {
  bj: { dial: "229", len: 10, ops: { mtn_open: "mtn", moov: "moov", sbin: "celtiis_bj" } },
  tg: { dial: "228", len: 8, ops: { moov_tg: "moov_tg", togocel: "togocom_tg" } },
  ci: { dial: "225", len: 10, ops: { mtn_ci: "mtn_ci" } },
  sn: { dial: "221", len: 9, ops: { free_sn: "free_sn" } },
  bf: { dial: "226", len: 8, ops: { moov_bf: "moov_bf" } },
  cg: { dial: "242", len: 9, ops: { mtn_cg: "mtn_cg" } },
};

// "momo_test" (numero de test) n'existe qu'en sandbox : refuse en production.
function depositChannel(env, country, operator) {
  const c = COUNTRIES[country];
  if (!c) return null;
  if (operator === "momo_test") return isSandbox(env) ? "mtn" : null;
  return c.ops[operator] || null;
}

// Indicatif + numero local ; null si le numero est invalide.
function depositPhone(country, raw) {
  const c = COUNTRIES[country];
  if (!c) return null;
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith(c.dial) && d.length > c.len) d = d.slice(c.dial.length);
  if (country === "bj" && d.length === 8) d = "01" + d;
  if (d.length !== c.len) return null;
  if (country === "bj" && !/^01\d{8}$/.test(d)) return null;
  return c.dial + d;
}

// Moov Benin peut renvoyer l'echec (FAILED) avec le motif dans response_operator.description.
const opReason = (d) => {
  const x = d && d.response_operator && d.response_operator.description;
  return String(Array.isArray(x) ? x[0] || "" : x || "");
};

export async function feexPush(env, { amount, phone, country, operator, description, callbackInfo }) {
  const channel = depositChannel(env, country, operator);
  if (!channel) throw new Error("Operateur non disponible");
  const number = depositPhone(country, phone);
  if (!number) throw new Error("Numero de telephone invalide");
  const res = await fetch(`${feexBase(env)}/api/transactions/public/requesttopay/${channel}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.FEEXPAY_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({
      amount: Math.round(amount),
      phoneNumber: number,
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
  if (String(d.status || "").toUpperCase() === "FAILED") throw new Error(d.reason || d.message || opReason(d) || "Paiement refuse");
  if (!d.reference) throw new Error("Reference FeexPay introuvable");
  return String(d.reference);
}

// Le statut n'est jamais cru sur parole : on interroge toujours Feexpay.
export async function feexStatus(env, reference) {
  const r = await fetch(`${feexBase(env)}/api/transactions/public/single/status/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${env.FEEXPAY_API_KEY}` },
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return { status: "UNKNOWN", amount: null };
  const amount = d && d.amount != null && Number.isFinite(Number(d.amount)) ? Number(d.amount) : null;
  return { status: String((d && d.status) || "UNKNOWN").toUpperCase(), amount };
}

// ---- Payouts (retraits) : memes pays/operateurs que les paiements ----
// Cle = code operateur envoye par l'application ; valeur = chemin FeexPay + network.
const PAYOUTS = {
  bj: { mtn_open: { path: "transfer/global", network: "MTN" }, moov: { path: "transfer/global", network: "MOOV" }, sbin: { path: "celtiis_bj" } },
  tg: { moov_tg: { path: "togo", network: "MOOV TG" }, togocel: { path: "togo", network: "TOGOCOM TG" } },
  ci: { mtn_ci: { path: "mtn_ci" }, moov_ci: { path: "moov_ci" }, wave_ci: { path: "wave_ci" }, orange_ci: { path: "orange_ci" } },
  sn: { free_sn: { path: "free_sn" }, orange_sn: { path: "orange_sn" }, wave_sn: { path: "wave_sn" } },
  bf: { moov_bf: { path: "moov_bf" }, orange_bf: { path: "orange_bf" }, wave_bf: { path: "wave_bf" } },
  cg: { mtn_cg: { path: "mtn_cg" } },
};
export function payoutRoute(country, operator) {
  const c = PAYOUTS[country];
  if (!c) return null;
  return c[operator] || null;
}
// Envoie un payout a FeexPay. Renvoie { reference } ou leve une erreur lisible.
export async function feexPayout(env, { amount, phone, country, operator, motif }) {
  const route = payoutRoute(country, operator);
  if (!route) throw new Error("Operateur de retrait non disponible");
  const number = depositPhone(country, phone);
  if (!number) throw new Error("Numero de telephone invalide");
  const body = {
    shop: env.FEEXPAY_SHOP_ID,
    amount: Math.round(amount),
    phoneNumber: number,
    motif: String(motif || "Retrait").slice(0, 40),
  };
  if (route.network) body.network = route.network;
  const res = await fetch(`${feexBase(env)}/api/payouts/public/${route.path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.FEEXPAY_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (d && (d.message || d.error)) || `Erreur FeexPay (${res.status})`;
    throw new Error(String(msg));
  }
  const reference = d && (d.payout_reference || d.reference || (d.data && d.data.reference));
  if (!reference) throw new Error("Reference de retrait introuvable");
  return { reference: String(reference), status: String((d && d.status) || "PENDING").toUpperCase() };
}
// Statut d'un payout : SUCCESSFUL / PENDING / FAILED / CANCELLED.
export async function feexPayoutStatus(env, reference) {
  const r = await fetch(`${feexBase(env)}/api/payouts/status/public/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${env.FEEXPAY_API_KEY}` },
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return { status: "UNKNOWN" };
  return { status: String((d && d.status) || "UNKNOWN").toUpperCase() };
}
export async function sb(env, path, { method = "GET", body, prefer } = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(String(env.SUPABASE_URL).replace(/\/$/, "") + path, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) throw new Error((d && (d.msg || d.message || d.error_description)) || `Supabase ${r.status}`);
  return d;
}

// Duree maximale d'attente d'un paiement Mobile Money (la demande sur le telephone ne dure pas plus) ;
// les virements bancaires (references AG_...) sont plus longs et expirent apres 40 minutes (tache planifiee Supabase).
const MM_WAIT_MS = 90 * 1000;

// Confirme un paiement aupres de Feexpay puis le marque 'approved' :
// le trigger SQL active l'acces et credite 1 piece (500 FCFA) au parrain.
// Un paiement annule ou expire (cancelled / expired / failed) est re-verifie : si l'argent est quand meme arrive
// chez Feexpay (paiement tardif), l'acces est active. Sinon il reste en echec, il ne reste jamais 'pending' pour toujours.
export async function settle(env, reference) {
  const [pay] = (await sb(env, `/rest/v1/payments?provider_ref=eq.${encodeURIComponent(reference)}&select=id,status,amount,created_at`)) || [];
  if (!pay) return { status: "unknown" };
  if (pay.status === "approved") return { status: "approved" };
  const s = await feexStatus(env, reference);
  const set = (status) => sb(env, `/rest/v1/payments?id=eq.${pay.id}&status=in.(pending,failed,cancelled,expired)`, { method: "PATCH", body: { status } });
  if (s.status === "SUCCESSFUL" && (s.amount == null || s.amount >= pay.amount)) { await set("approved"); return { status: "approved" }; }
  if (pay.status !== "pending") return { status: "failed" };
  if (s.status === "FAILED") { await set("failed"); return { status: "failed" }; }
  const isBank = String(reference).startsWith("AG_");
  if (!isBank && Date.now() - new Date(pay.created_at).getTime() > MM_WAIT_MS) { await set("expired"); return { status: "failed" }; }
  return { status: "pending" };
}
