import { json, sb, settle } from "../_lib.js";
import { readSession } from "../_session.js";

// Annulation d’un paiement par le client (bouton « Annuler l’attente ») : POST { reference }.
// Si Feexpay a déjà reçu l’argent, le paiement est validé au lieu d’être annulé. Sinon il passe à « cancelled ».
// Les paiements jamais terminés passent à « expired » après 40 minutes (tâche planifiée dans Supabase).
export async function onRequestPost({ request, env }) {
  try {
    const s = await readSession(env, request);
    if (!s) return json({ error: "Connecte-toi d’abord" }, 401);
    const b = await request.json().catch(() => ({}));
    const ref = String(b.reference || "").slice(0, 200);
    if (!ref) return json({ error: "Référence manquante" }, 400);
    const [pay] = (await sb(env, `/rest/v1/payments?provider_ref=eq.${encodeURIComponent(ref)}&select=id,status,user_id`)) || [];
    if (!pay) return json({ status: "unknown" });
    const [pr] = (await sb(env, `/rest/v1/profiles?id=eq.${pay.user_id}&select=google_sub`)) || [];
    if (pr && pr.google_sub && pr.google_sub !== s.sub) return json({ error: "Accès refusé" }, 403);
    const r = await settle(env, ref);
    if (r.status !== "pending") return json(r);
    await sb(env, `/rest/v1/payments?id=eq.${pay.id}&status=eq.pending`, { method: "PATCH", body: { status: "cancelled" } });
    return json({ status: "cancelled" });
  } catch {
    return json({ error: "Erreur serveur" }, 500);
  }
}
