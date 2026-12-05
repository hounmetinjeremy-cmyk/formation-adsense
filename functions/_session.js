// Session signée (cookie HttpOnly) : pas de secret Google, seulement SESSION_SECRET (Cloudflare).
const enc = new TextEncoder();
const dec = new TextDecoder();
export const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hmacKey = (secret) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function makeSession(env, user, days = 30) {
  const body = b64u(enc.encode(JSON.stringify({ ...user, exp: Date.now() + days * 864e5 })));
  const sig = b64u(await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), enc.encode(body)));
  return `${body}.${sig}`;
}

export async function readSession(env, request) {
  try {
    const m = /(?:^|;\s*)fa_session=([^;]+)/.exec(request.headers.get("cookie") || "");
    if (!m || !env.SESSION_SECRET) return null;
    const [body, sig] = m[1].split(".");
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(env.SESSION_SECRET), unb64u(sig), enc.encode(body)))) return null;
    const s = JSON.parse(dec.decode(unb64u(body)));
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export const sessionCookie = (value, maxAge) => `fa_session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
