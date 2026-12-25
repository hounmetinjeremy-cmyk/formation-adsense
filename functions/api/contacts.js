// Groupes de contacts WhatsApp : inscription (avec accord), compteur, fichier .vcf, retrait.
// Le fichier est disponible dès l'inscription et contient tous les membres actuels du groupe.
import { readSession } from "../_session.js";
import { json, sb } from "../_lib.js";

const SIZE = 100;
const T = "/rest/v1/contacts_statut";

function phone(raw) {
  const s = String(raw || "").trim();
  let d = s.replace(/\D/g, "");
  if (s.startsWith("+") || s.startsWith("00")) d = d.replace(/^00/, "");
  else if (d.length === 10 && d.startsWith("01")) d = "229" + d;
  else if (d.length === 8) d = "22901" + d;
  return d.length >= 10 && d.length <= 15 ? "+" + d : null;
}

async function state(env, sub) {
  const [me] = await sb(env, `${T}?google_sub=eq.${encodeURIComponent(sub)}&select=groupe,nom,phone`);
  const [last] = await sb(env, `${T}?select=groupe&order=groupe.desc&limit=1`);
  const g = me ? me.groupe : last ? last.groupe : 1;
  let count = (await sb(env, `${T}?groupe=eq.${g}&select=groupe`)).length;
  if (!me && count >= SIZE) count = 0;
  return { joined: !!me, groupe: g, count, size: SIZE, ready: !!me };
}

export async function onRequest({ request, env }) {
  const s = await readSession(env, request);
  if (!s) return json({ error: "Connecte-toi avec Google" }, 401);
  const mine = `${T}?google_sub=eq.${encodeURIComponent(s.sub)}`;
  try {
    if (request.method === "DELETE") {
      await sb(env, mine, { method: "DELETE" });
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
    const st = await state(env, s.sub);
    if (!new URL(request.url).searchParams.has("vcf")) return json(st);
    if (!st.ready) return json({ error: "Inscris-toi d’abord" }, 403);
    const rows = await sb(env, `${T}?groupe=eq.${st.groupe}&google_sub=neq.${encodeURIComponent(s.sub)}&select=nom,phone`);
    const vcf = rows.map((r) => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:;FZ ${r.nom};;;\r\nFN:FZ ${r.nom}\r\nTEL;TYPE=CELL:${r.phone}\r\nEND:VCARD\r\n`).join("");
    return new Response(vcf, { headers: { "Content-Type": "text/vcard; charset=utf-8", "Content-Disposition": `attachment; filename="famzone-groupe-${st.groupe}.vcf"`, "Cache-Control": "no-store" } });
  } catch {
    return json({ error: "Erreur serveur" }, 500);
  }
}
