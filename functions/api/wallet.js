import { json, configured, sb, clean } from "../_lib.js";

const hex = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// POST /api/wallet { code, secret, action: "get" | "withdraw", coins, operator, number }
// Le code parrain est public (lien d'invitation) : le portefeuille est protege par un secret prive
// genere dans le navigateur du client (seul son hash est enregistre).
export async function onRequestPost({ request, env }) {
  try {
    if (!configured(env)) return json({ error: "Service non configure" }, 500);
    const b = await request.json().catch(() => ({}));
    const code = clean(b.code);
    const secret = String(b.secret || "");
    if (code.length < 4 || secret.length < 16) return json({ error: "Session invalide" }, 401);
    const [p] = (await sb(env, `/rest/v1/profiles?ref_code=eq.${code}&select=id,paid,secret_hash`)) || [];
    if (!p || !p.secret_hash || p.secret_hash !== (await hex(secret))) return json({ error: "Session invalide" }, 401);

    const load = async () => {
      const [refs, outs] = await Promise.all([
        sb(env, `/rest/v1/referrals?referrer_id=eq.${p.id}&select=coins,created_at&order=created_at.desc&limit=100`),
        sb(env, `/rest/v1/withdrawals?user_id=eq.${p.id}&select=coins,amount,operator,status,created_at&order=created_at.desc&limit=100`),
      ]);
      const earned = (refs || []).reduce((a, r) => a + r.coins, 0);
      const used = (outs || []).filter((w) => w.status !== "rejected").reduce((a, w) => a + w.coins, 0);
      return {
        available: earned - used,
        refs: (refs || []).map((r) => ({ coins: r.coins, date: r.created_at })),
        outs: (outs || []).map((w) => ({ coins: w.coins, amount: w.amount, operator: w.operator, status: w.status, date: w.created_at })),
      };
    };

    let w = await load();
    if (b.action === "withdraw") {
      if (!p.paid) return json({ error: "Acces non active" }, 403);
      const coins = Math.floor(Number(b.coins));
      const op = /moov/i.test(b.operator) ? "MOOV" : /mtn/i.test(b.operator) ? "MTN" : null;
      if (!op) return json({ error: "Retrait possible vers MTN ou Moov uniquement" }, 400);
      if (!(coins >= 1) || coins > w.available) return json({ error: "Pieces insuffisantes" }, 400);
      let d = String(b.number || "").replace(/\D/g, "");
      if (d.startsWith("229") && d.length > 10) d = d.slice(3);
      if (d.length === 8) d = "01" + d;
      if (!/^01\d{8}$/.test(d)) return json({ error: "Numero Mobile Money invalide (01 XX XX XX XX)" }, 400);
      await sb(env, "/rest/v1/withdrawals", {
        method: "POST",
        body: { user_id: p.id, coins, amount: coins * 500, operator: op, number: d, status: "pending" },
      });
      w = await load();
    }
    return json(w);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur serveur" }, 500);
  }
}
