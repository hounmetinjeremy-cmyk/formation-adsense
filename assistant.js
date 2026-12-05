(() => {
  const st = () => { try { return JSON.parse(localStorage.getItem("fa_state_v1")) || {}; } catch (e) { return {}; } };
  const sec = document.getElementById("formation");
  if (!sec) return;
  const box = document.createElement("div");
  box.className = "card"; box.style.display = "none";
  box.innerHTML = '<h2>Assistant IA</h2><div id="aim" style="max-height:60vh;overflow:auto"></div><div id="aip" style="display:none;margin-top:8px"></div><div style="display:flex;gap:8px;margin-top:10px"><button class="btn o" id="aicam" style="width:auto;padding:0 14px" aria-label="Envoyer une capture">📷</button><input id="aiq" placeholder="Pose ta question…" maxlength="500"><button class="btn" id="aisend" style="width:auto;padding:0 18px">Envoyer</button></div><input type="file" id="aif" accept="image/*" style="display:none">';
  sec.appendChild(box);
  const m = box.querySelector("#aim"), q = box.querySelector("#aiq"), btn = box.querySelector("#aisend"), prev = box.querySelector("#aip"), fi = box.querySelector("#aif");
  const el = (t, css, txt) => { const e = document.createElement(t); e.style.cssText = css || ""; if (txt) e.textContent = txt; return e; };
  function add(role, text, items, img) {
    const u = role === "user";
    const b = el("div", "margin:8px 0;padding:10px 12px;border-radius:12px;font-size:.92rem;white-space:pre-wrap;" + (u ? "background:#2563EB;color:#fff;margin-left:20%" : "background:#EFF6FF;color:#0F172A;margin-right:8%"), text);
    if (img) { const im = el("img", "display:block;width:100%;max-width:220px;border-radius:8px;margin-bottom:6px"); im.src = img; b.prepend(im); }
    m.appendChild(b);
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
  async function api(path, p) {
    const r = await fetch("/api/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: st().code, ...p }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Erreur");
    return d;
  }
  const shrink = (file) => new Promise((ok, ko) => {
    const im = new Image();
    im.onload = () => { const k = Math.min(1, 1024 / Math.max(im.width, im.height)); const c = document.createElement("canvas"); c.width = im.width * k; c.height = im.height * k; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); ok(c.toDataURL("image/jpeg", 0.7)); };
    im.onerror = ko; im.src = URL.createObjectURL(file);
  });
  let pending = null;
  const showPrev = () => {
    prev.innerHTML = ""; prev.style.display = pending ? "flex" : "none";
    if (!pending) return;
    prev.style.cssText += ";align-items:center;gap:8px";
    const im = el("img", "height:48px;border-radius:8px"); im.src = pending;
    const x = el("button", "border:0;background:none;font-size:1.2rem;cursor:pointer", "✕"); x.onclick = () => { pending = null; showPrev(); };
    prev.append(im, x);
  };
  box.querySelector("#aicam").onclick = () => fi.click();
  fi.onchange = async () => { const f = fi.files[0]; fi.value = ""; if (!f) return; try { pending = await shrink(f); showPrev(); } catch (e) { add("assistant", "Image illisible, réessaie."); } };
  let ready = false;
  async function open() {
    if (!st().paid) { box.style.display = "none"; return; }
    box.style.display = "block";
    if (ready) return;
    ready = true;
    try { (await api("assistant", { init: 1 })).messages.forEach((x) => add(x.role, x.text, x.items)); }
    catch (e) { ready = false; add("assistant", "Assistant indisponible pour le moment."); }
  }
  async function send() {
    const t = q.value.trim(); if ((!t && !pending) || btn.disabled) return;
    const img = pending; q.value = ""; pending = null; showPrev(); btn.disabled = true; add("user", t, null, img);
    try {
      let msg = t;
      if (img) { const d = await api("describe", { image: img }); msg = ("[Capture : " + d.text + "] " + (t || "Que dois-je faire ?")).slice(0, 500); }
      const d = await api("assistant", { message: msg });
      add("assistant", d.reply, d.items);
      if (d.left != null && d.left <= 3) add("assistant", "Il te reste " + d.left + " message(s) aujourd’hui.");
    } catch (e) { add("assistant", e.message); }
    btn.disabled = false;
  }
  btn.onclick = send;
  q.onkeydown = (e) => { if (e.key === "Enter") send(); };
  document.addEventListener("click", (e) => { if (e.target.closest('[data-go="formation"]')) setTimeout(open, 50); });
})();
