/* Annulation d’un paiement : quand le client appuie sur « Annuler l’attente », le paiement est aussi annulé sur le serveur
   (il ne reste plus « en attente » pour toujours). Chargé à la fin de la page par _middleware.js. */
(function () {
  var last = null;
  try {
    if (typeof API !== "undefined" && API.pay) {
      var p0 = API.pay;
      API.pay = async function () {
        var r = await p0.apply(API, arguments);
        if (r && r.reference) last = r.reference;
        return r;
      };
    }
  } catch (e) {}
  function cancel() {
    if (!last) return;
    var ref = last;
    last = null;
    fetch("/api/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference: ref }) }).catch(function () {});
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("button");
    if (!b) return;
    if (b.id === "cancelwait" || /Annuler l.attente/i.test(b.textContent || "")) cancel();
  }, true);
})();

/* Retraits : frais de 10 % affichés avant validation. */
(function () {
  try {
    var old = 0, w0 = API.wallet, btn = $("wbtn"), line = document.createElement("p");
    btn.parentNode.insertBefore(line, btn);
    var net = function (c) { return c * 500 - Math.max(0, c - old) * 50; };
    var draw = function () {
      var c = coins(), g = c * 500, n = net(c);
      line.textContent = c ? "Retrait : " + fmt(g) + " · Frais : " + fmt(g - n) + " · Tu reçois : " + fmt(n) : "Frais de retrait : 10 %";
    };
    API.wallet = async function (a, x) {
      var r = await w0(a, x);
      old = r.old_left || 0;
      setTimeout(function () {
        draw();
        if (a === "withdraw" && r.outs && r.outs[0]) {
          var m = $("wmsg");
          m.textContent = m.textContent.replace(/Retrait de .*? FCFA/, "Retrait de " + fmt(r.outs[0].amount));
        }
      }, 0);
      return r;
    };
    var sim = document.querySelector("#sim ~ p");
    if (sim) sim.textContent += " Frais de retrait : 10 %.";
    draw();
    loadWallet();
  } catch (e) {}
})();

/* Accueil : accès gratuit aux vidéos TikTok des membres. */
(function () {
  var home = document.getElementById("accueil");
  if (!home) return;
  var a = document.createElement("a");
  a.href = "/videos.html";
  a.className = "btn round";
  a.style.textDecoration = "none";
  a.textContent = "▶ Voir les vidéos TikTok (gratuit)";
  home.prepend(a);
})();
