// DIAGNOSTIC TEMPORAIRE (a supprimer) : GET /api/diag, reserve aux connectes.
// Teste la cle FeexPay avec une reference bidon (aucun paiement, aucun debit) et indique le mode.
import { readSession } from "../_session.js";
import { json, isSandbox } from "../_lib.js";

export async function onRequestGet({ request, env }) {
  const s = await readSession(env, request);
  if (!s) return json({ error: "Connecte-toi d'abord" }, 401);
  const sandbox = isSandbox(env);
  const base = sandbox ? "https://sandbox-api.feexpay.me" : "https://api-v2.feexpay.me";
  let http = 0, body = "";
  try {
    const r = await fetch(`${base}/api/transactions/public/single/status/diag-test-000`, {
      headers: { Authorization: `Bearer ${env.FEEXPAY_API_KEY}` },
    });
    http = r.status;
    body = (await r.text()).slice(0, 200);
  } catch (e) {
    body = String(e && e.message ? e.message : e).slice(0, 200);
  }
  return json({
    mode: sandbox ? "sandbox" : "live",
    base,
    cle_type: String(env.FEEXPAY_API_KEY || "").split("_").slice(0, 2).join("_") || "VIDE",
    shop_longueur: String(env.FEEXPAY_SHOP_ID || "").length,
    reponse_http: http,
    reponse: body,
  });
}
