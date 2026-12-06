/* Ajouts au chat du centre de formation : défilement, textes à copier, liens cliquables, réactions (emojis). */
(function () {
  var f = document.getElementById("feed");
  if (!f) return;
  var S = {};
  try { S = JSON.parse(localStorage.getItem("fa_state_v1")) || {}; } catch (e) {}
  var R = {};
  try { R = JSON.parse(localStorage.getItem("fa_react") || "{}"); } catch (e) {}
  var EM = ["👍", "❤️", "😊", "🔥", "🙏"];
  var re = /(https?:\/\/[^\s<)]*[^\s<).,;:!?])/g;
  var waiting = false, burst = null;

  /* Le défilement se fait dans #feed (pas dans la page). */
  function bottom() { f.scrollTo({ top: f.scrollHeight, behavior: "smooth" }); }
  function top(n) {
    var y = n.getBoundingClientRect().top - f.getBoundingClientRect().top + f.scrollTop - 10;
    f.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  /* Copier dans le presse-papiers (avec solution de secours). */
  function copy(t) {
    function fb() {
      var a = document.createElement("textarea");
      a.value = t; a.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(a); a.select();
      try { document.execCommand("copy"); } catch (e) {}
      a.remove();
      return Promise.resolve();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).catch(fb);
    return fb();
  }

  /* Texte à copier : ⟦TEXTE|Titre⟧ … ⟦/TEXTE⟧ devient une carte avec un bouton Copier. */
  function card(title, body) {
    var d = document.createElement("div");
    d.style.cssText = "margin-top:10px;background:#fff;border:1px solid #CBD5E1;border-radius:14px;overflow:hidden";
    var h = document.createElement("div");
    h.textContent = title;
    h.style.cssText = "padding:9px 12px;font-weight:700;font-size:.85rem;background:#EFF6FF;color:#1D4ED8";
    var b = document.createElement("div");
    b.textContent = body;
    b.style.cssText = "padding:10px 12px;font-size:.85rem;white-space:pre-wrap;max-height:180px;overflow:auto";
    var btn = document.createElement("button");
    btn.type = "button"; btn.textContent = "📋 Copier le texte";
    btn.style.cssText = "display:block;width:100%;border:0;border-top:1px solid #E2E8F0;background:#2563EB;color:#fff;font-weight:700;padding:12px;font-size:.95rem;cursor:pointer";
    btn.onclick = function () {
      copy(body).then(function () {
        btn.textContent = "Copié ✅";
        setTimeout(function () { btn.textContent = "📋 Copier le texte"; }, 2500);
      });
    };
    d.appendChild(h); d.appendChild(b); d.appendChild(btn);
    return d;
  }
  function cards(n) {
    var t = n.textContent;
    if (t.indexOf("⟦TEXTE|") < 0) return;
    var head = t.split("⟦TEXTE|")[0].trim(), m, list = [], r2 = /⟦TEXTE\|([^⟧]*)⟧\n?([\s\S]*?)⟦\/TEXTE⟧/g;
    while ((m = r2.exec(t))) list.push([m[1], m[2].trim()]);
    n.textContent = head;
    list.forEach(function (c) { n.appendChild(card(c[0], c[1])); });
  }

  function lk(n) {
    if (n.nodeType === 3) {
      var t = n.nodeValue, m, i = 0, fr = document.createDocumentFragment();
      re.lastIndex = 0;
      if (!re.test(t)) return;
      re.lastIndex = 0;
      while ((m = re.exec(t))) {
        fr.appendChild(document.createTextNode(t.slice(i, m.index)));
        var a = document.createElement("a");
        a.href = m[1]; a.textContent = m[1].replace(/^https?:\/\//, ""); a.target = "_blank"; a.rel = "noopener";
        a.style.cssText = "color:#2563EB;font-weight:600;text-decoration:underline;word-break:break-all";
        fr.appendChild(a);
        i = m.index + m[0].length;
      }
      fr.appendChild(document.createTextNode(t.slice(i)));
      n.parentNode.replaceChild(fr, n);
    } else if (n.nodeType === 1 && n.tagName !== "A" && n.tagName !== "BUTTON") {
      Array.prototype.slice.call(n.childNodes).forEach(lk);
    }
  }

  function hash(t) {
    var h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function bar(m) {
    if (m.querySelector(".fa-r")) return;
    var text = (m.textContent || "").trim();
    if (text.length < 3) return;
    var key = hash(text.slice(0, 200));
    var box = document.createElement("div");
    box.className = "fa-r";
    box.style.cssText = "display:flex;gap:6px;margin-top:8px;flex-wrap:wrap";
    function paint() {
      Array.prototype.forEach.call(box.children, function (b) {
        var on = R[key] === b.getAttribute("data-e");
        b.style.background = on ? "#DBEAFE" : "#fff";
        b.style.borderColor = on ? "#2563EB" : "#E2E8F0";
        b.style.opacity = !R[key] || on ? "1" : ".45";
      });
    }
    EM.forEach(function (e) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = e; b.setAttribute("data-e", e); b.setAttribute("aria-label", "Réagir " + e);
      b.style.cssText = "border:1px solid #E2E8F0;border-radius:999px;background:#fff;padding:4px 10px;font-size:1rem;line-height:1.2;cursor:pointer";
      b.onclick = function () {
        R[key] = R[key] === e ? "" : e;
        try { localStorage.setItem("fa_react", JSON.stringify(R)); } catch (x) {}
        paint();
        fetch("/api/react", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: S.code, key: key, emoji: R[key], snippet: text.slice(0, 120) }) }).catch(function () {});
      };
      box.appendChild(b);
    });
    m.appendChild(box);
    paint();
  }

  function handle(n) {
    if (n.nodeType !== 1 || !n.classList.contains("msg")) return;
    if (n.classList.contains("u")) { bottom(); return; }          // message envoyé : on descend
    if (n.id === "typing") { waiting = true; bottom(); return; }   // le coach écrit…
    cards(n); lk(n); bar(n);
    if (waiting) {                                                 // réponse du coach : on l’affiche depuis son début
      waiting = false;
      setTimeout(function () { top(n); }, 30);
    } else if (!burst) {                                           // historique à l’ouverture : depuis le premier message
      burst = n;
      setTimeout(function () { top(burst); burst = null; }, 80);
    }
  }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(handle); });
  }).observe(f, { childList: true });
  Array.prototype.forEach.call(f.querySelectorAll(".msg"), handle);
})();
