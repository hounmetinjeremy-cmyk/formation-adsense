import { json, configured, sb, feexPayoutStatus } from "../_lib.js";

// Webhook FeexPay (payouts). Signature : HMAC_SHA256(secret, timestamp + "." + delivery_id + "." + corps)
// En-tetes : x-feexpay-signature, x-feexpay-timestamp, x-feexpay-delivery-id, x-feexpay-event.
const enc = new TextEncoder();

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function onRequest({ request, env }) {
  try {
    if (!configured(env)) return json({ error: "Service non configure" }, 500);
    if (request.method !== "POST") return json({ error: "Methode non autorisee" }, 405);

    const raw = await request.text();
    const secret = env.FEEXPAY_PAYOUT_WEBHOOK_SECRET;
    if (secret) {
      const ts = request.headers.get("x-feexpay-timestamp") || "";
      const id = request.headers.get("x-feexpay-delivery-id") || "";
      const sig = (request.headers.get("x-feexpay-signature") || "").trim().toLowerCase();
      if (!ts || !id || !sig) return json({ error: "Signature manquante" }, 401);
      const expected = await hmac(secret, `${ts}.${id}.${raw}`);
      if (!same(sig, expected)) return json({ error: "Signature invalide" }, 401);
      const age = Math.abs(Date.now() / 1000 - Number(ts));
      if (!(age < 600)) return json({ error: "Horodatage trop ancien" }, 401);
    }

    const b = JSON.parse(raw || "{}");
    const data = b.data || b;
    const ref = String(data.payout_reference || data.reference || b.payout_reference || "").slice(0, 200);
    if (!ref) return json({ error: "Reference manquante" }, 400);

    // Le statut du webhook n'est jamais cru sur parole : on interroge FeexPay.
    const s = await feexPayoutStatus(env, ref);
    const status = s.status === "SUCCESSFUL" ? "paid" : s.status === "FAILED" || s.status === "CANCELLED" ? "rejected" : "pending";
    if (status !== "pending") {
      await sb(env, `/rest/v1/withdrawals?reference=eq.${encodeURIComponent(ref)}&status=eq.pending`, {
        method: "PATCH",
        body: { status, processed_at: new Date().toISOString() },
        prefer: "return=minimal",
      });
    }
    return json({ ok: true, reference: ref, status });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
