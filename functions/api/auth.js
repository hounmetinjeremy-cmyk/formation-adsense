import { makeSession, readSession, sessionCookie, unb64u } from "../_session.js";

const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", ...headers } });

// Vérifie le jeton Google (signature RS256, audience = ton ID client, expiration, e-mail vérifié).
async function verifyGoogle(idToken, clientId) {
  const [h, p, s] = String(idToken || "").split(".");
  if (!h || !p || !s) throw new Error("Jeton invalide");
  const header = JSON.parse(new TextDecoder().decode(unb64u(h)));
  const jwks = await (await fetch("https://www.googleapis.com/oauth2/v3/certs")).json();
  const jwk = (jwks.keys || []).find((k) => k.kid === header.kid);
  if (!jwk || header.alg !== "RS256") throw new Error("Jeton invalide");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(s), new TextEncoder().encode(h + "." + p));
  if (!ok) throw new Error("Signature invalide");
  const c = JSON.parse(new TextDecoder().decode(unb64u(p)));
  const issOk = c.iss === "accounts.google.com" || c.iss === "https://accounts.google.com";
  if (c.aud !== clientId || !issOk || c.exp * 1000 < Date.now() || !c.email_verified) throw new Error("Connexion Google refusée");
  return c;
}

export async function onRequestGet({ request, env }) {
  const s = await readSession(env, request);
  return s ? json({ email: s.email, name: s.name }) : json({ error: "Non connecté" }, 401);
}

export async function onRequestPost({ request, env }) {
  try {
    const b = await request.json().catch(() => ({}));
    if (b.logout) return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
    if (!env.SESSION_SECRET || !env.GOOGLE_CLIENT_ID) return json({ error: "Connexion non configurée" }, 500);
    const c = await verifyGoogle(b.credential, env.GOOGLE_CLIENT_ID);
    const value = await makeSession(env, { sub: c.sub, email: c.email, name: c.name || "" });
    return json({ ok: true, email: c.email }, 200, { "Set-Cookie": sessionCookie(value, 30 * 86400) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 401);
  }
}
