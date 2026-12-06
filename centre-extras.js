/* Ajouts au chat du centre de formation : défilement, liens cliquables, réactions (emojis) sous les messages du coach. */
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
    } else if (n.nodeType === 1 && n.tagName !== "A") {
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
    lk(n); bar(n);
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
