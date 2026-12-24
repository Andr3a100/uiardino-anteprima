/* La barra di ricerca in cima a ogni pagina: arrivo, partenza, ospiti. Non manda niente a nessuno e non ricorda niente:
   porta alla pagina «Prenota» con le date scritte nell'indirizzo, e lì se ne occupa prenota.js. */
(function () {
  "use strict";
  var modulo = document.querySelector("[data-cerca]");
  if (!modulo) { return; }
  var arrivo = modulo.elements.arrivo, partenza = modulo.elements.partenza, ospiti = modulo.elements.ospiti;
  function due(n) { return String(n).padStart(2, "0"); }
  function testo(d) { return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()); }
  function dopo(giorno, n) { var p = giorno.split("-"); return testo(new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n)); }
  var oggi = testo(new Date()), domanda = new URLSearchParams(window.location.search);
  arrivo.min = oggi;
  partenza.min = dopo(oggi, 1);
  ["arrivo", "partenza"].forEach(function (nome) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(domanda.get(nome) || "")) { modulo.elements[nome].value = domanda.get(nome); }
  });
  if (/^[1-8]$/.test(domanda.get("ospiti") || "")) { ospiti.value = domanda.get("ospiti"); }
  arrivo.addEventListener("change", function () {
    if (!arrivo.value) { return; }
    partenza.min = dopo(arrivo.value, 1);
    if (partenza.value && partenza.value <= arrivo.value) { partenza.value = ""; }
  });
  modulo.addEventListener("submit", function (evento) {
    evento.preventDefault();
    var pezzi = [];
    if (arrivo.value) { pezzi.push("arrivo=" + arrivo.value); }
    if (arrivo.value && partenza.value > arrivo.value) { pezzi.push("partenza=" + partenza.value); }
    pezzi.push("ospiti=" + ospiti.value);
    window.location.href = modulo.getAttribute("data-pagina") + "?" + pezzi.join("&") + "#date";
  });
})();
