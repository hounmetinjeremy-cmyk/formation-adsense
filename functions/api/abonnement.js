// Abonnement mensuel (1 500 FCFA). La commission du parrain (1 pièce = 500 FCFA) est créée par la base
// quand le paiement passe à « approved ». Séparé du paiement de la formation.
import { readSession } from "../_session.js";
import { json, clean, sb, feexPush, feexStatus } from "../_lib.js";

const S = "/rest/v1/sub_payments";
const P = "/rest/v1/profiles";
const AMOUNT = 1475; // + frais FeexPay = environ 1500 payés par le client

const hex = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// Vérifie auprès de FeexPay les paiements récents encore en attente (même si la page a été fermée).
async function reconcile(env, sub) {
  const rows = await sb(env, `${S}?google_sub=eq.${sub}&status=eq.pending&select=id,provider_ref,amount&order=created_at.desc&limit=3`);
  for (const p of rows) {
    const s = await feexStatus(env, p.provider_ref);
    const status = s.status === "SUCCESSFUL" && (s.amount == null || s.amount >= p.amount) ? "approved" : s.status === "FAILED" ? "failed" : null;
    if (status) await sb(env, `${S}?id=eq.${p.id}&status=eq.pending`, { method: "PATCH", body: { status } });
  }
}

async function state(env, sub) {
  await reconcile(env, sub);
  const [a] = await sb(env, `${S}?google_sub=eq.${sub}&status=eq.approved&expires_at=gt.${new Date().toISOString()}&select=expires_at&order=expires_at.desc&limit=1`);
  const [p] = await sb(env, `${P}?google_sub=eq.${sub}&select=ref_code&limit=1`);
  return { active: !!a, until: a ? a.expires_at : null, code: p ? p.ref_code : null };
}

export async function onRequest({ request, env }) {
  const s = await readSession(env, request);
  if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
  const sub = encodeURIComponent(s.sub);
  try {
    if (request.method === "GET") return json(await state(env, sub));
    if (request.method !== "POST" || !(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "Demande invalide" }, 400);
    const b = await request.json().catch(() => ({}));
    const recent = await sb(env, `${S}?google_sub=eq.${sub}&created_at=gt.${new Date(Date.now() - 3600000).toISOString()}&select=id`);
    if (recent.length >= 5) return json({ error: "Trop d’essais. Réessaie dans une heure." }, 429);

    let ref = clean(b.ref);
    let [p] = await sb(env, `${P}?google_sub=eq.${sub}&select=id,ref_code,referred_by&limit=1`);
    if (!p) {
      const code = clean(b.code);
      const secret = String(b.secret || "");
      if (code.length < 4 || secret.length < 16) return json({ error: "Session invalide, recharge la page" }, 400);
      const sh = await hex(secret);
      [p] = await sb(env, `${P}?ref_code=eq.${code}&select=id,ref_code,referred_by,secret_hash,google_sub`);
      if (p) {
        if (p.google_sub || (p.secret_hash && p.secret_hash !== sh)) return json({ error: "Ce code est déjà utilisé" }, 409);
        await sb(env, `${P}?id=eq.${p.id}`, { method: "PATCH", body: { google_sub: s.sub, google_email: s.email, secret_hash: sh } });
      } else {
        const u = await sb(env, "/auth/v1/admin/users", { method: "POST", body: { email: `${code.toLowerCase()}@users.formoney.site`, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true } });
        [p] = await sb(env, P, { method: "POST", prefer: "return=representation", body: { id: u.id, ref_code: code, secret_hash: sh, google_sub: s.sub, google_email: s.email } });
      }
    }
    if (ref && ref !== p.ref_code && !p.referred_by) await sb(env, `${P}?id=eq.${p.id}`, { method: "PATCH", body: { referred_by: ref } });

    const reference = await feexPush(env, { amount: AMOUNT, phone: b.phone, country: String(b.country || ""), operator: String(b.operator || ""), description: "Abonnement FamZone", callbackInfo: "ABO" });
    await sb(env, S, { method: "POST", body: { google_sub: s.sub, user_id: p.id, amount: AMOUNT, provider_ref: reference } });
    return json({ status: "pending" });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
