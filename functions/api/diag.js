// DIAGNOSTIC TEMPORAIRE (a supprimer) : GET /api/diag, reserve au proprietaire.
//  - sans parametre : teste la cle FeexPay avec une reference bidon (aucun paiement, aucun debit) et indique le mode ;
//  - avec ?ref=REFERENCE : demande a FeexPay ou en est ce paiement (statut et motif renvoye par l'operateur).
import { readSession } from "../_session.js";
import { json, isSandbox } from "../_lib.js";

const OWNER = "jeremyhounmetin@gmail.com";

export async function onRequestGet({ request, env }) {
  const s = await readSession(env, request);
  if (!s) return json({ error: "Connecte-toi d'abord" }, 401);
  if (String(s.email || "").toLowerCase() !== OWNER) return json({ error: "Reserve au proprietaire" }, 403);
  const sandbox = isSandbox(env);
  const base = sandbox ? "https://sandbox-api.feexpay.me" : "https://api-v2.feexpay.me";
  const ref = new URL(request.url).searchParams.get("ref") || "diag-test-000";
  let http = 0, body = "";
  try {
    const r = await fetch(`${base}/api/transactions/public/single/status/${encodeURIComponent(ref)}`, {
      headers: { Authorization: `Bearer ${env.FEEXPAY_API_KEY}` },
    });
    http = r.status;
    body = (await r.text()).slice(0, 1200);
  } catch (e) {
    body = String(e && e.message ? e.message : e).slice(0, 200);
  }
  let reponse = body;
  try { reponse = JSON.parse(body); } catch {}
  return json({
    mode: sandbox ? "sandbox" : "live",
    reference: ref,
    cle_type: String(env.FEEXPAY_API_KEY || "").split("_").slice(0, 2).join("_") || "VIDE",
    shop_longueur: String(env.FEEXPAY_SHOP_ID || "").length,
    reponse_http: http,
    reponse,
  });
}
