import { json, clean, configured, isSandbox, feexPush, sb } from "../_lib.js";
import { ngnAmount, feexBankTransfer } from "../_ng.js";

const PRICE = 1500;
// Mobile Money : 1475 envoyé à FeexPay + 1,7 % de frais = environ 1500 payés par le client.
const MOMO_AMOUNT = 1475;

const hex = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// Diagnostic : la page remplace certains mots (declined, unauthorized, rejected...) par « Demande refusée par l'opérateur ».
// On glisse un caractère invisible dans ces mots pour que l'erreur exacte s'affiche telle quelle.
const exact = (m) =>
  String(m || "Erreur serveur").replace(/(insufficient|enough|balance|invalid|wrong|time|expired|cancel|declin|reject|denied|allowed|unauthori)/gi, (w) => w[0] + "\u200B" + w.slice(1));

// GET /api/pay : mode test (option "Momo Test") et prix en nairas pour le Nigeria (converti du prix en FCFA).
export async function onRequestGet({ env }) {
  let ngn = null;
  try { ngn = await ngnAmount(env, PRICE); } catch {}
  return json({ sandbox: isSandbox(env), ngn });
}

// POST /api/pay { code, secret, pseudo, referrer_code, country, operator, phone } : paiement de 1 500 FCFA.
// Mobile Money (Benin, Togo, Cote d'Ivoire, Congo, Senegal, Burkina) ou virement bancaire en nairas (Nigeria).
export async function onRequestPost({ request, env }) {
  try {
    if (!configured(env)) {
      const manque = ["FEEXPAY_API_KEY", "FEEXPAY_SHOP_ID", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !env[k]);
      return json({ error: "Paiement non configure : variable vide ou absente (" + manque.join(", ") + ")" }, 500);
    }
    const b = await request.json().catch(() => ({}));
    const code = clean(b.code);
    let ref = clean(b.referrer_code);
    const secret = String(b.secret || "");
    if (code.length < 4 || secret.length < 16) return json({ error: "Session invalide, recharge la page" }, 400);
    if (ref === code) ref = "";
    const pseudo = String(b.pseudo || "").trim().slice(0, 30);
    const sh = await hex(secret);

    let [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=id,paid,secret_hash`)) || [];
    if (!p) {
      const u = await sb(env, "/auth/v1/admin/users", {
        method: "POST",
        body: { email: `${code.toLowerCase()}@users.formoney.site`, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true },
      });
      const rows = await sb(env, "/rest/v1/profiles", {
        method: "POST",
        prefer: "return=representation",
        body: { id: u.id, ref_code: code, pseudo, referred_by: ref || null, secret_hash: sh },
      });
      p = rows[0];
    } else if (!p.secret_hash) {
      await sb(env, `/rest/v1/profiles?id=eq.${p.id}`, { method: "PATCH", body: { secret_hash: sh } });
    } else if (p.secret_hash !== sh) {
      return json({ error: "Ce code est deja utilise" }, 409);
    }
    if (p.paid) return json({ status: "approved" });

    let reference;
    let charged = PRICE;
    let extra = {};
    if (String(b.country || "") === "ng") {
      // Nigeria : le prix en FCFA est converti en nairas ; le client vire ce montant sur un compte temporaire.
      const amount = await ngnAmount(env, PRICE);
      const t = await feexBankTransfer(env, { amount, description: "Formation AdSense", callbackInfo: code });
      reference = t.reference;
      extra = { bank: t.bank, amount_expected: t.amount_expected, currency: "NGN" };
    } else {
      charged = MOMO_AMOUNT;
      reference = await feexPush(env, {
        amount: MOMO_AMOUNT, phone: b.phone, country: String(b.country || ""), operator: String(b.operator || ""),
        description: "Formation AdSense", callbackInfo: code,
      });
    }
    await sb(env, "/rest/v1/payments", {
      method: "POST",
      body: { user_id: p.id, amount: charged, provider_ref: reference, referrer_code: ref || null },
    });
    return json({ status: "pending", reference, ...extra });
  } catch (e) {
    return json({ error: "Erreur exacte : " + exact(e instanceof Error ? e.message : "") }, 500);
  }
}
