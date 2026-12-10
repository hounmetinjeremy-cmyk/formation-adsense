/* Nigeria : paiement par virement bancaire (montant converti en nairas), sans quitter le site.
   Ce fichier complete index.html sans le modifier (charge a la fin de la page par _middleware.js). */
(function () {
  if (typeof COUNTRIES === "undefined" || typeof API === "undefined") return;
  var NF = function (n) { return Number(n).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " "); };
  var ngn = null, box = null, tick = 0, BUSY = false;
  if (!COUNTRIES.some(function (c) { return c.id === "ng"; })) {
    COUNTRIES.push({ id: "ng", flag: "\uD83C\uDDF3\uD83C\uDDEC", name: "Nigeria", dial: "234", len: 0, ph: "", ops: [["Virement bancaire", "bank_transfer_ng"]] });
  }
  var noteEl = document.querySelector("#payform .note");
  var NOTE0 = noteEl ? noteEl.textContent : "";

  function toggle() {
    var ng = cid === "ng";
    var ph = document.querySelector("#payform .phone"), lab = document.querySelector('#payform label[for="dphone"]');
    if (ph) ph.style.display = ng ? "none" : "";
    if (lab) lab.style.display = ng ? "none" : "";
    var b = document.querySelector("#pay .amt b");
    if (b && !S.paid) b.textContent = ng ? (ngn ? NF(ngn) + " NGN" : "Calcul en cours") : "1 000 FCFA";
    if (!BUSY) $("paybtn").textContent = ng ? (ngn ? "PAYER " + NF(ngn) + " NGN" : "PAYER") : "PAYER 1 000 FCFA";
    if (noteEl) noteEl.textContent = ng ? "Tu recevras un numéro de compte : fais le virement depuis l’application de ta banque. Montant converti depuis 1 000 FCFA au taux du jour." : NOTE0;
  }

  var drawPay0 = drawPay;
  drawPay = function () {
    if (cid === "ng" && !curOp) curOp = "bank_transfer_ng";
    drawPay0();
    toggle();
  };
  var drawList0 = drawList;
  drawList = function () {
    drawList0();
    if (sheetMode === "w") { var e = document.querySelector('#clist [data-c="ng"]'); if (e) e.remove(); }
  };

  function line(label, value) {
    var p = document.createElement("p");
    p.style.margin = "4px 0";
    p.appendChild(document.createTextNode(label + " : "));
    var b = document.createElement("b");
    b.textContent = value;
    p.appendChild(b);
    return p;
  }
  function closeNG() {
    clearInterval(tick);
    if (box) box.style.display = "none";
    $("payform").style.display = S.paid ? "none" : "block";
  }
  function countdown(exp) {
    clearInterval(tick);
    var el = document.getElementById("ngcd");
    function upd() {
      var ms = new Date(exp).getTime() - Date.now();
      if (!isFinite(ms)) { el.textContent = ""; return; }
      if (ms <= 0) { el.textContent = "Ce compte a expiré."; return; }
      var m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
      el.textContent = "Valable encore " + m + " min " + (s < 10 ? "0" : "") + s + " s";
    }
    upd();
    tick = setInterval(upd, 1000);
  }
  async function followNG(ref, exp) {
    var id = ++polling;
    var end = exp ? new Date(exp).getTime() + 120000 : Date.now() + 1800000;
    while (id === polling) {
      await new Promise(function (x) { setTimeout(x, 5000); });
      if (id !== polling) return;
      var r = {};
      try { r = await API.status(ref); } catch (e) {}
      if (id !== polling) return;
      if (r.status === "approved") { closeNG(); S.paid = true; save(); render(); loadWallet(); say("paymsg", "Paiement reçu : accès activé."); return; }
      if (r.status === "failed") { closeNG(); perr("Le virement n’a pas abouti. Relance le paiement."); return; }
      if (Date.now() > end) { closeNG(); perr("Le compte a expiré. Relance le paiement pour obtenir un nouveau compte."); return; }
    }
  }
  function showNG(r) {
    if (!box) {
      box = document.createElement("div");
      box.id = "ngbox";
      box.className = "wait";
      $("wait").parentNode.insertBefore(box, $("wait"));
    }
    var bk = r.bank || {};
    box.textContent = "";
    var t = document.createElement("b");
    t.textContent = "Fais un virement bancaire";
    box.appendChild(t);
    var intro = document.createElement("p");
    intro.textContent = "Depuis l’application de ta banque, envoie exactement ce montant sur ce compte :";
    box.appendChild(intro);
    box.appendChild(line("Montant exact", NF(r.amount_expected) + " NGN"));
    box.appendChild(line("Banque", bk.name));
    box.appendChild(line("Numéro de compte", bk.number));
    box.appendChild(line("Nom du compte", bk.holder));
    var cd = document.createElement("p");
    cd.id = "ngcd";
    box.appendChild(cd);
    var warn = document.createElement("p");
    warn.textContent = "Un montant différent est refusé par la banque. Ce compte ne sert qu’une seule fois. Ton accès s’active tout seul dès que le virement arrive.";
    box.appendChild(warn);
    var cp = document.createElement("button");
    cp.type = "button";
    cp.className = "btn o";
    cp.style.marginTop = "8px";
    cp.textContent = "Copier le numéro de compte";
    cp.onclick = function () {
      var done = function () { cp.textContent = "Numéro copié"; };
      if (navigator.clipboard) navigator.clipboard.writeText(bk.number).then(done).catch(function () {});
    };
    box.appendChild(cp);
    var cn = document.createElement("button");
    cn.type = "button";
    cn.className = "lnk";
    cn.textContent = "Annuler l’attente";
    cn.onclick = function () { polling++; closeNG(); say("paymsg", "Attente annulée. Tu peux relancer le paiement quand tu veux."); };
    box.appendChild(cn);
    box.style.display = "block";
    $("payform").style.display = "none";
    countdown(bk.expires_at);
    followNG(r.reference, bk.expires_at);
  }

  async function payNG() {
    perr("");
    $("paymsg").style.display = "none";
    var ref = $("ref").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    if (ref && ref === S.code) return perr("Tu ne peux pas utiliser ton propre code.");
    S.ref = ref;
    S.pseudo = $("pseudo").value.trim().slice(0, 30);
    save();
    $("paybtn").disabled = true;
    try {
      var r = await API.pay({ pseudo: S.pseudo, referrer_code: ref, country: "ng", operator: "bank_transfer_ng", phone: "" });
      if (r.status === "approved") { S.paid = true; save(); loadWallet(); say("paymsg", "Accès activé."); render(); }
      else if (r.bank) showNG(r);
      else perr("Réponse inattendue du service de paiement.");
    } catch (e) { perr(frError(e.message)); }
    $("paybtn").disabled = false;
  }
  var pay0 = $("paybtn").onclick;
  $("paybtn").onclick = function (e) { return cid === "ng" ? payNG() : pay0.call(this, e); };

  /* Bouton Payer : animation pendant l'envoi de la demande (le bouton est desactive par la page). */
  var btn = $("paybtn");
  function setBusy(on) {
    BUSY = on;
    if (on) {
      btn.dataset.label = btn.textContent;
      btn.textContent = "";
      var sp = document.createElement("span");
      sp.className = "spin";
      sp.style.cssText = "display:inline-block;width:16px;height:16px;margin:0 10px -3px 0;border:3px solid rgba(255,255,255,.4);border-top-color:#fff";
      btn.appendChild(sp);
      btn.appendChild(document.createTextNode("Envoi en cours…"));
    } else {
      btn.textContent = btn.dataset.label || "PAYER 1 000 FCFA";
      toggle();
    }
  }
  new MutationObserver(function () {
    if (btn.disabled && !BUSY) setBusy(true);
    else if (!btn.disabled && BUSY) setBusy(false);
  }).observe(btn, { attributes: true, attributeFilter: ["disabled"] });

  /* Pendant l'attente de la validation, on garde le formulaire cache : sinon le client peut cliquer une 2e fois
     et envoyer une 2e demande, ce qui bloque la premiere chez l'operateur. */
  var render0 = render;
  render = function () {
    render0();
    if ($("wait").style.display === "block") $("payform").style.display = "none";
  };
  var wp = document.createElement("p");
  wp.textContent = "La notification peut mettre jusqu’à 2 minutes à arriver, surtout avec MOOV. Ne relance pas tout de suite : une 2e demande peut bloquer la première.";
  $("wait").insertBefore(wp, $("cancelwait"));

  fetch("/api/pay").then(function (r) { return r.json(); }).then(function (d) {
    if (d && d.ngn) ngn = d.ngn;
    toggle();
  }).catch(function () {});
})();
