export async function onRequestGet({ env }) {
  const key = env.OPENROUTER_API_KEY || "";
  const body = {
    model: env.ASSISTANT_MODEL || "deepseek/deepseek-v4.1-flash",
    messages: [{ role: "user", content: "dis ok" }],
    max_tokens: 20,
    temperature: 0.3,
    reasoning: { enabled: false },
    provider: { sort: "price", allow_fallbacks: true },
    usage: { include: true },
  };
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const t = await r.text();
  return new Response(JSON.stringify({ orLen: key.length, model: body.model, status: r.status, body: t.slice(0, 300) }), { headers: { "content-type": "application/json" } });
}
