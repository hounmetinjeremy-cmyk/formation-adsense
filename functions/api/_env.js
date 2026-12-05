export async function onRequestGet({ env }) {
  const k = Object.keys(env).sort();
  return new Response(JSON.stringify({
    keys: k,
    or: typeof env.OPENROUTER_API_KEY,
    orLen: (env.OPENROUTER_API_KEY || "").length,
    sb: typeof env.SUPABASE_URL,
  }), { headers: { "content-type": "application/json" } });
}
