/* Centre de formation — chat mobile */
(function () {
  const KEY = "fa_state_v1";
  const $ = (id) => document.getElementById(id);
  const feed = $("feed"), empty = $("empty"), input = $("input"), sendBtn = $("sendBtn");
  const thumbs = $("thumbs"), file = $("file"), sheet = $("sheet"), panel = $("panel"), toastEl = $("toast");

  let S = {};
  try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { S = {}; }
  const code = String(S.code || "").trim();
  let busy = false;
  let shot = null;
  let ocrText = "";
  let ocrPending = false;

  const MODULES = [
    ["1", "Créer mon blog Blogger", "Comment créer mon blog Blogger étape par étape ?"],
    ["2", "Pages obligatoires", "Quelles pages obligatoires ajouter (à propos, contact, confidentialité) ?"],
    ["3", "Écrire des articles", "Comment écrire mes premiers articles pour être accepté par AdSense ?"],
    ["4", "Relier AdSense", "Comment relier mon blog à Google AdSense et faire la demande ?"],
    ["5", "Parrainage", "Comment fonctionne le parrainage à 500 FCFA ?"]
  ];

  function toast(t) {
    toastEl.textContent = t;
    toastEl.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove("on"), 2600);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function scroll() {
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  }

  function bubble(role, text, items, image) {
    empty.style.display = "none";
    const d = document.createElement("div");
    d.className = "msg " + (role === "user" ? "u" : "a");
    let h = esc(text);
    if (image) h += '<img src="' + image + '" alt="capture">';
    if (items && items.length) {
      h += '<div class="mods">' + items.map((i) => '<button data-mod="' + esc(i.slug) + '">' + esc(i.title) + "</button>").join("") + "</div>";
    }
    d.innerHTML = h;
    feed.appendChild(d);
    scroll();
    return d;
  }

  function typing() {
    const d = document.createElement("div");
    d.className = "msg a";
    d.id = "typing";
    d.textContent = "…";
    feed.appendChild(d);
    scroll();
    return d;
  }

  async function api(path, body) {
    const r = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ code: code }, body || {}))
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Erreur réseau");
    return d;
  }

  function lock(v) {
    busy = v;
    sendBtn.disabled = v || (!input.value.trim() && !shot);
  }

  async function send(text) {
    const msg = String(text == null ? input.value : text).trim();
    if (busy) return;
    
    if (!msg && !shot) return;
    if (!code) { toast("Ouvre l’application et active ton accès."); return; }
    const img = shot;
    const recognized = ocrText;
    input.value = "";
    shot = null;
    ocrText = "";
    thumbs.innerHTML = "";
    lock(true);
    bubble("user", msg || "Voici ma capture d’écran", null, img);
    const t = typing();
    try {
      let extra = "";
      if (img) {
        try {
          const d = await api("/api/describe", { image: img });
          extra = String(d.text || "").trim();
        } catch (err) {
          console.warn("Description visuelle indisponible :", err);
        }
      }
      const captureContext = [
        recognized ? "TEXTE LU AUTOMATIQUEMENT (OCR) :\n" + recognized : "",
        extra ? "DESCRIPTION VISUELLE :\n" + extra : ""
      ].filter(Boolean).join("\n\n");
      const imageOnlyInstruction = img && !msg
        ? "L’utilisateur envoie uniquement cette capture d’écran, sans question écrite. Tu dois analyser la capture et fournir directement un diagnostic utile : identifier la page ou l’application, expliquer ce qui est affiché, relever les erreurs ou blocages visibles et indiquer la prochaine action à effectuer. N’exige pas que l’utilisateur rédige une question. Si la lecture de l’image est réellement insuffisante, explique précisément ce qui reste illisible."
        : "";
      const imageFallback = img
        ? "CAPTURE D’ÉCRAN JOINTE : l’utilisateur a envoyé une image. Analyse les informations de cette capture à partir du texte reconnu et de la description visuelle disponibles. Si ces informations sont insuffisantes, demande une nouvelle capture plus nette."
        : "";
      const full = [msg, imageOnlyInstruction, captureContext ? "Capture d’écran :\n" + captureContext : "", imageFallback].filter(Boolean).join("\n\n").slice(0, 6500);
      const d = await api("/api/assistant", { message: full });
      t.remove();
      bubble("assistant", d.reply || "…", d.items);
      if (typeof d.left === "number" && d.left <= 3) toast("Il te reste " + d.left + " message(s) aujourd’hui.");
    } catch (e) {
      t.remove();
      bubble("assistant", e.message || "Erreur, réessaie.");
    } finally {
      lock(false);
    }
  }

  function openSheet(html) {
    panel.innerHTML = html;
    sheet.classList.add("on");
  }
  function closeSheet() {
    sheet.classList.remove("on");
  }

  function drawer() {
    let h = "<h3>Modules</h3>";
    MODULES.forEach((m) => {
      h += '<button class="item" data-ask="' + esc(m[2]) + '"><span class="n">' + m[0] + "</span>" + esc(m[1]) + "</button>";
    });
    h += "<h3>Recharge</h3>";
    h += '<button class="item hist" data-topup="1">Recharger mon crédit IA</button>';
    openSheet(h);
  }

  function topup() {
    let h = "<h3>Recharge</h3>";
    h += '<button class="item" data-pack="400"><span class="n">+</span>400 FCFA — 1 mois de plus</button>';
    h += '<button class="item" data-pack="600"><span class="n">+</span>600 FCFA — crédit illimité 1 mois</button>';
    h += '<button class="item hist" data-close="1">Fermer</button>';
    openSheet(h);
  }

  function pick() {
    file.value = "";
    file.click();
  }

  file.addEventListener("change", () => {
    const f = file.files && file.files[0];
    if (!f) return;
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1800 / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(im.src);
      shot = c.toDataURL("image/jpeg", 0.85);
      ocrText = "";
      const thisShot = shot;
      ocrPending = true;
      thumbs.innerHTML = '<img src="' + shot + '" alt="capture">' +
        '<span id="ocrStatus" style="font-size:12px;color:#64748B;align-self:center">Lecture du texte…</span>';
      sendBtn.disabled = false;
      if (window.Tesseract) {
        window.Tesseract.recognize(shot, "fra+eng", { logger: function (m) {
          const status = document.getElementById("ocrStatus");
          if (status && m.status === "recognizing text") status.textContent = "Lecture… " + Math.round((m.progress || 0) * 100) + "%";
        }}).then(function (result) {
          ocrText = String(result.data && result.data.text || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 4200);
          const status = document.getElementById("ocrStatus");
          if (status) status.textContent = ocrText ? "Texte détecté ✓" : "Aucun texte détecté";
        }).catch(function (err) {
          if (shot !== thisShot) return;
          console.warn("OCR indisponible :", err);
          const status = document.getElementById("ocrStatus");
          if (status) status.textContent = "Lecture automatique indisponible";
        }).finally(function () { if (shot === thisShot) ocrPending = false; });
      } else {
        ocrPending = false;
        const status = document.getElementById("ocrStatus");
        if (status) status.textContent = "OCR indisponible — la capture sera envoyée";
        sendBtn.disabled = false;
      }
    };
    im.onerror = () => toast("Image illisible.");
    im.src = URL.createObjectURL(f);
  });

  input.addEventListener("input", () => { sendBtn.disabled = busy || (!input.value.trim() && !shot); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } });
  sendBtn.addEventListener("click", () => send());
  $("plusBtn").addEventListener("click", pick);
  $("menuBtn").addEventListener("click", drawer);
  $("topupBtn").addEventListener("click", topup);
  $("newBtn").addEventListener("click", () => {
    feed.innerHTML = "";
    feed.appendChild(empty);
    empty.style.display = "";
    input.value = "";
    shot = null;
    ocrText = "";
    thumbs.innerHTML = "";
    sendBtn.disabled = true;
    init();
  });

  sheet.addEventListener("click", (e) => {
    if (e.target === sheet) return closeSheet();
    const ask = e.target.closest("[data-ask]");
    if (ask) { closeSheet(); send(ask.getAttribute("data-ask")); return; }
    if (e.target.closest("[data-topup]")) { closeSheet(); topup(); return; }
    const pack = e.target.closest("[data-pack]");
    if (pack) { closeSheet(); toast("Recharge " + pack.getAttribute("data-pack") + " FCFA bientôt disponible."); return; }
    if (e.target.closest("[data-close]")) closeSheet();
  });

  feed.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mod]");
    if (b) send("Explique-moi le module " + b.getAttribute("data-mod") + " en détail.");
  });

  async function init() {
    if (!code) {
      empty.style.display = "";
      empty.querySelector("h1").textContent = "Accès non activé";
      empty.querySelector("p").textContent = "Retourne sur l’application pour activer ton accès (1 000 FCFA).";
      return;
    }
    try {
      const d = await api("/api/assistant", { init: true });
      (d.messages || []).forEach((m) => bubble(m.role, m.text, m.items));
    } catch (e) {
      bubble("assistant", e.message || "Connexion impossible.");
    }
  }

  init();
})();
