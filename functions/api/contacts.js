// Contacts WhatsApp : inscription (avec accord), nouveaux contacts en .vcf sans doublons, retrait.
import { readSession } from "../_session.js";
import { json, sb } from "../_lib.js";

const T = "/rest/v1/contacts_statut";
const D = "/rest/v1/contact_downloads";

function phone(raw) {
  const s = String(raw || "").trim();
  let d = s.replace(/\D/g, "");
  if (s.startsWith("+") || s.startsWith("00")) d = d.replace(/^00/, "");
  else if (d.length === 10 && d.startsWith("01")) d = "229" + d;
  else if (d.length === 8) d = "22901" + d;
  return d.length >= 10 && d.length <= 15 ? "+" + d : null;
}

// Supabase renvoie au plus 1000 lignes par demande : on lit par pages.
async function pages(env, path) {
  const all = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await sb(env, `${path}&limit=1000&offset=${offset}`);
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

async function lists(env, sub) {
  const all = await pages(env, `${T}?select=google_sub,nom,phone,consent_at&order=consent_at.asc,google_sub.asc`);
  const done = await pages(env, `${D}?google_sub=eq.${encodeURIComponent(sub)}&select=phone&order=phone.asc`);
  const got = new Set(done.map((r) => r.phone));
  const others = all.filter((r) => r.google_sub !== sub);
  return { all, others, fresh: others.filter((r) => !got.has(r.phone)), joined: all.some((r) => r.google_sub === sub) };
}

async function state(env, sub) {
  const { all, others, fresh, joined } = await lists(env, sub);
  const day = Date.now() - 24 * 3600 * 1000;
  return {
    joined,
    ready: joined,
    count: all.length,
    today: all.filter((r) => Date.parse(r.consent_at) >= day).length,
    fresh: joined ? fresh.length : 0,
    taken: joined ? others.length - fresh.length : 0
  };
}

export async function onRequest({ request, env }) {
  const s = await readSession(env, request);
  if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
  try {
    if (request.method === "DELETE") {
      await sb(env, `${T}?google_sub=eq.${encodeURIComponent(s.sub)}`, { method: "DELETE" });
      return json(await state(env, s.sub));
    }
    if (request.method === "POST") {
      if (!(request.headers.get("content-type") || "").includes("application/json")) return json({ error: "Demande invalide" }, 400);
      const b = await request.json().catch(() => ({}));
      const nom = String(b.nom || "").replace(/[\r\n;,\\]/g, " ").trim().slice(0, 40);
      const num = phone(b.phone);
      if (!nom || !num) return json({ error: "Nom ou numéro invalide" }, 400);
      if (b.consent !== true) return json({ error: "Coche la case d’accord" }, 400);
      try {
        await sb(env, "/rest/v1/rpc/join_statut", { method: "POST", body: { p_sub: s.sub, p_nom: nom, p_phone: num } });
      } catch {
        return json({ error: "Inscription impossible. Ce numéro est peut-être déjà inscrit." }, 409);
      }
      return json(await state(env, s.sub));
    }
    const q = new URL(request.url).searchParams;
    if (!q.has("vcf")) return json(await state(env, s.sub));
    const { others, fresh, joined } = await lists(env, s.sub);
    if (!joined) return json({ error: "Inscris-toi d’abord" }, 403);
    // vcf=1 : seulement les nouveaux. vcf=tout : tout reprendre (fichier perdu).
    const list = q.get("vcf") === "tout" ? others : fresh;
    if (!list.length) return json({ error: "Aucun nouveau contact pour le moment" }, 404);
    const vcf = list.map((r) => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:;FZ ${r.nom};;;\r\nFN:FZ ${r.nom}\r\nTEL;TYPE=CELL:${r.phone}\r\nEND:VCARD\r\n`).join("");
    const rows = fresh.map((r) => ({ google_sub: s.sub, phone: r.phone }));
    if (rows.length) {
      try { await sb(env, D, { method: "POST", body: rows }); } catch {}
    }
    return new Response(vcf, { headers: { "Content-Type": "text/vcard; charset=utf-8", "Content-Disposition": 'attachment; filename="famzone-contacts.vcf"', "Cache-Control": "no-store" } });
  } catch {
    return json({ error: "Erreur serveur" }, 500);
  }
}
