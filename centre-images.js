/* Images guides dans le chat : [[IMG:fichier.jpg|légende]] -> image du bucket public "guides". */
(function () {
  var f = document.getElementById("feed");
  if (!f) return;
  var BASE = "https://iamszhdzkhfrqvvlxjlx.supabase.co/storage/v1/object/public/guides/";
  var re = /\[\[IMG:([A-Za-z0-9._-]+)(?:\|([^\]]*))?\]\]/g;
  function figure(file, cap) {
    var w = document.createElement("a");
    w.href = BASE + file; w.target = "_blank"; w.rel = "noopener";
    w.style.cssText = "display:block;margin-top:10px;text-decoration:none";
    var i = document.createElement("img");
    i.src = BASE + file; i.alt = cap || ""; i.loading = "lazy";
    i.style.cssText = "display:block;width:100%;max-width:380px;margin:0;border-radius:12px;border:1px solid #CBD5E1";
    i.onerror = function () { w.remove(); };
    w.appendChild(i);
    if (cap) {
      var c = document.createElement("div");
      c.textContent = cap;
      c.style.cssText = "font-size:.8rem;color:#475569;margin-top:4px";
      w.appendChild(c);
    }
    return w;
  }
  function walk(n) {
    if (n.nodeType === 3) {
      var t = n.nodeValue;
      if (t.indexOf("[[IMG:") < 0) return;
      var fr = document.createDocumentFragment(), m, i = 0;
      re.lastIndex = 0;
      while ((m = re.exec(t))) {
        fr.appendChild(document.createTextNode(t.slice(i, m.index)));
        fr.appendChild(figure(m[1], m[2]));
        i = m.index + m[0].length;
      }
      fr.appendChild(document.createTextNode(t.slice(i)));
      n.parentNode.replaceChild(fr, n);
    } else if (n.nodeType === 1 && n.tagName !== "A" && n.tagName !== "BUTTON" && n.tagName !== "VIDEO" && n.tagName !== "IMG") {
      Array.prototype.slice.call(n.childNodes).forEach(walk);
    }
  }
  function handle(n) {
    if (n.nodeType !== 1 || !n.classList.contains("msg") || n.classList.contains("u") || n.id === "typing") return;
    setTimeout(function () { walk(n); }, 150);
  }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) { m.addedNodes.forEach(handle); });
  }).observe(f, { childList: true });
  Array.prototype.forEach.call(f.querySelectorAll(".msg"), handle);
})();
