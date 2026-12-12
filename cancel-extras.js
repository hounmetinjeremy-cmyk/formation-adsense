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
