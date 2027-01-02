// Barre d’onglets commune à toute l’application (icônes au trait), et un seul profil.
(function () {
  function icon(d, size) {
    return '<svg width="' + (size || 24) + '" height="' + (size || 24) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;margin:0 auto 2px">' + d + "</svg>";
  }
  var I = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M18 15c2.5.6 4 2.6 4 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    book: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 10h18M16 15h2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'
  };
  var tab = "text-decoration:none;background:none;border:0;color:#334155;font:600 11px system-ui;text-align:center;flex:1;padding:0";
  var round = "width:52px;height:52px;border-radius:50%;background:#16A34A;color:#fff;display:flex;align-items:center;justify-content:center;flex:none;border:0;padding:0;text-decoration:none";
  function link(href, name, label) {
    return '<a href="' + href + '" style="' + tab + '">' + icon(I[name]) + label + "</a>";
  }

  var nav = document.querySelector("nav");
  if (location.pathname.indexOf("/app") === 0) {
    var home = document.getElementById("home"), add = document.getElementById("add"), me = document.getElementById("me");
    home.style.cssText = tab;
    home.innerHTML = icon(I.home) + "Accueil";
    add.style.cssText = round;
    add.innerHTML = icon(I.plus, 28);
    var contacts = nav.querySelector('a[href="/contacts"]');
    contacts.style.cssText = tab;
    contacts.innerHTML = icon(I.users) + "Contacts";
    var formation = nav.querySelector('a[href="/centre"]');
    formation.href = "/?vue=formation";
    formation.style.cssText = tab;
    formation.innerHTML = icon(I.book) + "Formation";
    nav.insertAdjacentHTML("beforeend", link("/?vue=portefeuille", "wallet", "Portefeuille"));
    me.innerHTML = icon(I.user, 28);
    me.onclick = function () { location.href = "/?vue=profil"; };
    var account = document.querySelector('#profile a[href="/"]');
    if (account) account.href = "/?vue=profil";
    var v = new URLSearchParams(location.search).get("vue");
    if (v === "publier") window.show("add");
    if (v === "annonces") window.show("profile");
    return;
  }
  if (!nav) { nav = document.createElement("nav"); document.body.appendChild(nav); }
  nav.style.cssText = "position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-around;align-items:center;background:#fff;border-top:1px solid #E2E8F0;padding:8px 0 calc(8px + env(safe-area-inset-bottom));z-index:5";
  nav.innerHTML = link("/app", "home", "Accueil") + link("/contacts", "users", "Contacts") +
    '<a href="/app?vue=publier" aria-label="Publier" style="' + round + '">' + icon(I.plus, 28) + "</a>" +
    link("/?vue=formation", "book", "Formation") + link("/?vue=portefeuille", "wallet", "Portefeuille");
  document.body.style.paddingBottom = "90px";
})();
