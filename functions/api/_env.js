export async function onRequestGet({ env }) {
  const key = env.OPENROUTER_API_KEY || "";
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "deepseek/deepseek-v4.1-flash", max_tokens: 20, messages: [{ role: "user", content: "dis ok" }] }),
  });
  const t = await r.text();
  return new Response(JSON.stringify({ orLen: key.length, head: key.slice(0, 8), status: r.status, body: t.slice(0, 300) }), { headers: { "content-type": "application/json" } });
}
