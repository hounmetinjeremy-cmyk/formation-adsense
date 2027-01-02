// Barre d’onglets commune à toute l’application, et un seul profil.
(function () {
  var nav = document.querySelector("nav");
  if (location.pathname.indexOf("/app") === 0) {
    var me = document.getElementById("me");
    if (me) me.onclick = function () { location.href = "/?vue=profil"; };
    nav.querySelector('a[href="/centre"]').href = "/?vue=formation";
    var wallet = document.createElement("a");
    wallet.href = "/?vue=portefeuille";
    wallet.innerHTML = "👛<br>Portefeuille";
    nav.appendChild(wallet);
    var account = document.querySelector('#profile a[href="/"]');
    if (account) account.href = "/?vue=profil";
    var v = new URLSearchParams(location.search).get("vue");
    if (v === "publier") window.show("add");
    if (v === "annonces") window.show("profile");
    return;
  }
  if (!nav) { nav = document.createElement("nav"); document.body.appendChild(nav); }
  nav.style.cssText = "position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-around;align-items:center;background:#fff;border-top:1px solid #E2E8F0;padding:8px 0 calc(8px + env(safe-area-inset-bottom));z-index:5";
  var a = "text-decoration:none;color:#334155;font:600 12px system-ui;text-align:center";
  var plus = "text-decoration:none;background:#16A34A;color:#fff;border-radius:50%;width:54px;height:54px;font:32px/52px system-ui;text-align:center";
  nav.innerHTML = '<a href="/app" style="' + a + '">🏠<br>Accueil</a><a href="/contacts" style="' + a + '">👥<br>Contacts</a><a href="/app?vue=publier" aria-label="Publier" style="' + plus + '">+</a><a href="/?vue=formation" style="' + a + '">🎓<br>Formation</a><a href="/?vue=portefeuille" style="' + a + '">👛<br>Portefeuille</a>';
  document.body.style.paddingBottom = "90px";
})();
