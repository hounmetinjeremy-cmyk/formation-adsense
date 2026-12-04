import { json, configured, settle } from "../_lib.js";

// GET /api/verify?reference=... : suivi du paiement par l'application.
// POST /api/verify : webhook Feexpay (la reference est relue puis verifiee aupres de Feexpay).
export async function onRequest({ request, env }) {
  try {
    if (!configured(env)) return json({ error: "Paiement non configure" }, 500);
    let ref;
    if (request.method === "GET") {
      ref = new URL(request.url).searchParams.get("reference");
    } else if (request.method === "POST") {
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
