import { json, clean, sb } from "../_lib.js";
import { readSession } from "../_session.js";

const hex = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// Accès gratuit pour des comptes Google précis : variable Cloudflare FREE_ACCESS_EMAILS (adresses séparées par des virgules).
// L’adresse vient du jeton Google vérifié (session signée) : elle ne peut pas être falsifiée.
// Crée (ou met à jour) le profil de l’appareil, le marque payé et le lie au compte Google.
export async function onRequestPost({ request, env }) {
  try {
    const s = await readSession(env, request);
    const list = String(env.FREE_ACCESS_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
    if (!s || !s.email || !list.includes(String(s.email).toLowerCase())) return json({ error: "Non autorisé" }, 403);
    const b = await request.json().catch(() => ({}));
    const code = clean(b.code);
    const secret = String(b.secret || "");
    if (code.length < 4 || secret.length < 16) return json({ error: "Session invalide, recharge la page" }, 400);
    const sh = await hex(secret);
    const pseudo = String(b.pseudo || "").trim().slice(0, 30);
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=id,secret_hash,google_sub`)) || [];
    if (!p) {
      const u = await sb(env, "/auth/v1/admin/users", {
        method: "POST",
        body: { email: `${code.toLowerCase()}@users.formoney.site`, password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true },
      });
      await sb(env, "/rest/v1/profiles", { method: "POST", body: { id: u.id, ref_code: code, pseudo, secret_hash: sh, paid: true, google_sub: s.sub, google_email: s.email } });
      return json({ status: "approved" });
    }
    if (p.secret_hash && p.secret_hash !== sh) return json({ error: "Ce code est deja utilise" }, 409);
    if (p.google_sub && p.google_sub !== s.sub) return json({ error: "Ce profil appartient à un autre compte Google" }, 409);
    await sb(env, `/rest/v1/profiles?id=eq.${p.id}`, { method: "PATCH", body: { paid: true, secret_hash: p.secret_hash || sh, google_sub: s.sub, google_email: s.email } });
    return json({ status: "approved" });
  } catch {
    return json({ error: "Erreur serveur" }, 500);
  }
}
