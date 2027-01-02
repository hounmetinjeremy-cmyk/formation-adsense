// Le téléchargement des contacts est réservé aux abonnés.
import { readSession } from "../_session.js";
import { sb } from "../_lib.js";

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/contacts" || !url.searchParams.has("vcf")) return next();
  const s = await readSession(env, request);
  if (!s) return next();
  const rows = await sb(env, `/rest/v1/sub_payments?google_sub=eq.${encodeURIComponent(s.sub)}&status=eq.approved&expires_at=gt.${new Date().toISOString()}&select=id&limit=1`);
  return rows.length ? next() : Response.redirect(url.origin + "/abonnement.html", 302);
}
