// Utilitaires communs (paiement Feexpay + Supabase). Secrets Cloudflare Pages :
// FEEXPAY_API_KEY, FEEXPAY_SHOP_ID, FEEXPAY_MODE (sandbox | live), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
export const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const clean = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

export const configured = (env) =>
  ["FEEXPAY_API_KEY", "FEEXPAY_SHOP_ID", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].every((k) => env[k]);

const feexBase = (env) => (env.FEEXPAY_MODE === "live" ? "https://api-v2.feexpay.me" : "https://sandbox-api.feexpay.me");
const CHANNEL = { mtn_open: "mtn", moov: "moov", sbin: "celtiis_bj" };

// Benin : 229 + 01 + 8 chiffres
function phoneBj(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("229") && d.length > 10) d = d.slice(3);
  if (d.length === 8) d = "01" + d;
  return /^01\d{8}$/.test(d) ? "229" + d : null;
}

export async function feexPush(env, { amount, phone, operator, description, callbackInfo }) {
  const channel = CHANNEL[operator];
  if (!channel) throw new Error("Operateur non disponible");
  const number = phoneBj(phone);
  if (!number) throw new Error("Numero Mobile Money invalide (format 01 XX XX XX XX)");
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
  if (!res.ok) throw new Error(d.message || d.error || `Feexpay [${res.status}]`);
  if (String(d.status || "").toUpperCase() === "FAILED") throw new Error(d.reason || d.message || "Paiement refuse");
  if (!d.reference) throw new Error("Reference Feexpay introuvable");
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

// Confirme un paiement aupres de Feexpay puis le marque 'approved' :
// le trigger SQL active l'acces et credite 1 piece (500 FCFA) au parrain.
export async function settle(env, reference) {
  const [pay] = (await sb(env, `/rest/v1/payments?provider_ref=eq.${encodeURIComponent(reference)}&select=id,status,amount`)) || [];
  if (!pay) return { status: "unknown" };
  if (pay.status === "approved") return { status: "approved" };
  if (pay.status === "failed") return { status: "failed" };
  const s = await feexStatus(env, reference);
  const set = (status) => sb(env, `/rest/v1/payments?id=eq.${pay.id}&status=eq.pending`, { method: "PATCH", body: { status } });
  if (s.status === "SUCCESSFUL" && (s.amount == null || s.amount >= pay.amount)) { await set("approved"); return { status: "approved" }; }
  if (s.status === "FAILED") { await set("failed"); return { status: "failed" }; }
  return { status: "pending" };
}
