// PWA : enregistre le service worker et propose l'installation (Android/Chrome + conseil iPhone).
(function () {
  if ("serviceWorker" in navigator) {
    addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }
  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  if (standalone) return;
  var KEY = "fa_pwa_hide";
  try { if (localStorage.getItem(KEY) === "1") return; } catch (e) {}

  function bar(text, action) {
    if (document.getElementById("fa-pwa")) return;
    var d = document.createElement("div");
    d.id = "fa-pwa";
    d.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:99999;display:flex;align-items:center;gap:10px;background:#1E40AF;color:#fff;border-radius:14px;padding:12px 14px;font:14px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 6px 20px rgba(15,23,42,.3)";
    var s = document.createElement("span");
    s.style.flex = "1";
    s.textContent = text;
    d.appendChild(s);
    if (action) {
      var b = document.createElement("button");
      b.textContent = "Installer";
      b.style.cssText = "border:0;border-radius:10px;padding:8px 14px;background:#fff;color:#1E40AF;font:600 14px system-ui,sans-serif;cursor:pointer";
      b.onclick = action;
      d.appendChild(b);
    }
    var x = document.createElement("button");
    x.textContent = "\u2715";
    x.setAttribute("aria-label", "Fermer");
    x.style.cssText = "border:0;background:transparent;color:#fff;font-size:18px;cursor:pointer;padding:4px 6px";
    x.onclick = function () {
      d.remove();
      try { localStorage.setItem(KEY, "1"); } catch (e) {}
    };
    d.appendChild(x);
    document.body.appendChild(d);
  }

  var deferred = null;
  addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    bar("Installe l\u2019application sur ton t\u00e9l\u00e9phone", function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.finally(function () {
        deferred = null;
        var el = document.getElementById("fa-pwa");
        if (el) el.remove();
      });
    });
  });
  addEventListener("appinstalled", function () {
    var el = document.getElementById("fa-pwa");
    if (el) el.remove();
  });

  var ua = navigator.userAgent || "";
  if (/iphone|ipad|ipod/i.test(ua) && !/crios|fxios|edgios/i.test(ua)) {
    addEventListener("load", function () {
      setTimeout(function () {
        bar("Pour installer : touche Partager, puis \u00ab Sur l\u2019\u00e9cran d\u2019accueil \u00bb.", null);
      }, 2500);
    });
  }
})();
