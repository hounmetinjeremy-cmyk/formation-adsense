import { json, clean, configured, feexPush, sb } from "../_lib.js";

const PRICE = 1000;

// POST /api/pay { code, pseudo, referrer_code, phone, operator } : demande de paiement Mobile Money de 1 000 FCFA.
export async function onRequestPost({ request, env }) {
  try {
    if (!configured(env)) return json({ error: "Paiement non configure" }, 500);
    const b = await request.json().catch(() => ({}));
    const code = clean(b.code);
    let ref = clean(b.referrer_code);
    if (code.length < 4) return json({ error: "Code invalide" }, 400);
    if (ref === code) ref = "";
    const pseudo = String(b.pseudo || "").trim().slice(0, 30);

    let [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=id,paid`)) || [];
    if (!p) {
      const u = await sb(env, "/auth/v1/admin/users", {
        method: "POST",
        body: { email: `${code.toLowerCase()}@users.formoney.site`, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true },
      });
      const rows = await sb(env, "/rest/v1/profiles", {
        method: "POST",
        prefer: "return=representation",
        body: { id: u.id, ref_code: code, pseudo, referred_by: ref || null },
      });
      p = rows[0];
    }
    if (p.paid) return json({ status: "approved" });

    const reference = await feexPush(env, {
      amount: PRICE, phone: b.phone, operator: b.operator, description: "Formation AdSense", callbackInfo: code,
    });
    await sb(env, "/rest/v1/payments", {
      method: "POST",
      body: { user_id: p.id, amount: PRICE, provider_ref: reference, referrer_code: ref || null },
    });
    return json({ status: "pending", reference });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
