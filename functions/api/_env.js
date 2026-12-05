export async function onRequestGet({ env }) {
  const out = {};
  for (const k of ["OPENROUTER_API_KEY","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","FEEXPAY_API_KEY","FEEXPAY_WEBHOOK_SECRET","FEEXPAY_WHSEC","FEEXPAY_SHOP_ID"]) {
    out[k] = (env[k] || "").length;
  }
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json" } });
}
