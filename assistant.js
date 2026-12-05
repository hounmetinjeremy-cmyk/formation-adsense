(() => {
  const st = () => { try { return JSON.parse(localStorage.getItem("fa_state_v1")) || {}; } catch (e) { return {}; } };
  const sec = document.getElementById("formation");
  if (!sec) return;
  const box = document.createElement("div");
  box.className = "card"; box.style.display = "none";
  box.innerHTML = '<h2>Assistant IA</h2><div id="aim" style="max-height:60vh;overflow:auto"></div><div style="display:flex;gap:8px;margin-top:10px"><input id="aiq" placeholder="Pose ta question…" maxlength="500"><button class="btn" id="aisend" style="width:auto;padding:0 18px">Envoyer</button></div>';
  sec.appendChild(box);
  const m = box.querySelector("#aim"), q = box.querySelector("#aiq"), btn = box.querySelector("#aisend");
  const el = (t, css, txt) => { const e = document.createElement(t); e.style.cssText = css || ""; if (txt) e.textContent = txt; return e; };
  function add(role, text, items) {
    const u = role === "user";
    m.appendChild(el("div", "margin:8px 0;padding:10px 12px;border-radius:12px;font-size:.92rem;white-space:pre-wrap;" + (u ? "background:#2563EB;color:#fff;margin-left:20%" : "background:#EFF6FF;color:#0F172A;margin-right:8%"), text));
    (items || []).forEach((it) => {
      const c = el("div", "margin:6px 0 10px");
      if (it.video) {
        const v = /\/embed\//.test(it.video) ? el("iframe", "width:100%;aspect-ratio:16/9;border:0;border-radius:12px") : el("video", "width:100%;border-radius:12px");
        v.src = it.video; v.controls = true; v.preload = "none"; v.allowFullscreen = true; c.appendChild(v);
      }
      (it.steps || []).forEach((s, i) => {
        const r = el("div", "margin:8px 0");
        r.appendChild(el("b", "", (i + 1) + ". " + s.text));
        if (s.image) { const im = el("img", "display:block;width:100%;border-radius:10px;margin-top:6px;border:1px solid #E2E8F0"); im.src = s.image; im.loading = "lazy"; r.appendChild(im); }
        c.appendChild(r);
      });
      m.appendChild(c);
    });
    m.scrollTop = m.scrollHeight;
  }
  async function api(p) {
    const r = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: st().code, ...p }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Erreur");
    return d;
  }
  let ready = false;
  async function open() {
    if (!st().paid) { box.style.display = "none"; return; }
    box.style.display = "block";
    if (ready) return;
    ready = true;
    try { (await api({ init: 1 })).messages.forEach((x) => add(x.role, x.text, x.items)); }
    catch (e) { ready = false; add("assistant", "Assistant indisponible pour le moment."); }
  }
  async function send() {
    const t = q.value.trim(); if (!t || btn.disabled) return;
    q.value = ""; btn.disabled = true; add("user", t);
    try {
      const d = await api({ message: t });
      add("assistant", d.reply, d.items);
      if (d.left != null && d.left <= 3) add("assistant", "Il te reste " + d.left + " message(s) aujourd’hui.");
    } catch (e) { add("assistant", e.message); }
    btn.disabled = false;
  }
  btn.onclick = send;
  q.onkeydown = (e) => { if (e.key === "Enter") send(); };
  document.addEventListener("click", (e) => { if (e.target.closest('[data-go="formation"]')) setTimeout(open, 50); });
})();
