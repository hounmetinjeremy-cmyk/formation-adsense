import { json, configured, settle } from "../_lib.js";

// Comparaison à temps constant
function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// GET /api/verify?reference=... : suivi du paiement par l'application.
// POST /api/verify : webhook (en-tête Authorization: Bearer <FEEXPAY_WEBHOOK_SECRET>).
// Dans les deux cas, le statut est vérifié auprès de Feexpay avant toute validation.
export async function onRequest({ request, env }) {
  try {
    if (!configured(env)) return json({ error: "Paiement non configure" }, 500);
    let ref;
    if (request.method === "GET") {
      ref = new URL(request.url).searchParams.get("reference");
    } else if (request.method === "POST") {
      if (env.FEEXPAY_WEBHOOK_SECRET) {
        const h = request.headers.get("Authorization") || "";
        const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
        if (!same(token, String(env.FEEXPAY_WEBHOOK_SECRET))) return json({ error: "Non autorise" }, 401);
      }
      const b = await request.json().catch(() => ({}));
      ref = b.reference || (b.data && b.data.reference) || (b.transaction && b.transaction.reference) || b.transactionId;
    } else {
      return json({ error: "Methode non autorisee" }, 405);
    }
    ref = String(ref || "").slice(0, 200);
    if (!ref) return json({ error: "Reference manquante" }, 400);
    return json(await settle(env, ref));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
