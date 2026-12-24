/* Il modulo dei contatti. Due strade, e chi scrive sceglie:
   - «Manda la richiesta»: il messaggio arriva a noi attraverso il server delle prenotazioni (servizio.js);
   - «Apri in WhatsApp»: il messaggio si compone qui e lo manda chi scrive, dal suo telefono.
   Se il server non c'è resta solo WhatsApp, e la pagina lo dice. */
(function () {
  "use strict";
  var modulo = document.querySelector("[data-componi]");
  if (!modulo) { return; }
  var whatsapp = modulo.querySelector("[data-componi-whatsapp]"), anteprima = modulo.querySelector("[data-componi-anteprima]"), esito = modulo.querySelector("[data-componi-esito]");
  var manda = modulo.querySelector("[data-componi-manda]"), numero = whatsapp.getAttribute("data-numero"), servizio = window.Prenotazioni;
  function valore(nome) { return modulo.elements[nome].value.trim(); }
  function di(testo, tipo) {
    esito.textContent = testo;
    esito.className = "avviso" + (tipo === "errore" ? " avviso-errore" : " avviso-fatto");
    esito.hidden = !testo;
  }
  function aggiorna() {
    var linee = ["Buongiorno,", valore("messaggio") || "(scrivi qui il tuo messaggio)"];
    if (valore("argomento")) { linee.splice(1, 0, "Scrivo per: " + valore("argomento") + "."); }
    if (valore("nome")) { linee.push(valore("nome")); }
    var testo = linee.join("\n");
    anteprima.textContent = testo;
    whatsapp.href = numero + "?text=" + encodeURIComponent(testo);
  }
  modulo.addEventListener("input", aggiorna);
  modulo.addEventListener("submit", function (evento) {
    evento.preventDefault();
    if (!servizio) { return; }
    if (!modulo.elements.consenso.checked) { di("Per mandare il messaggio serve il tuo consenso all'uso dei dati per risponderti.", "errore"); modulo.elements.consenso.focus(); return; }
    manda.disabled = true;
    servizio.chiedi("POST", "/informazioni", { nome: valore("nome"), contatto: valore("contatto"), messaggio: (valore("argomento") ? "[" + valore("argomento") + "] " : "") + valore("messaggio"),
      consenso: modulo.elements.consenso.checked, sito_web: modulo.elements.sito_web.value })
      .then(function () { modulo.reset(); aggiorna(); di("Messaggio ricevuto: ti rispondiamo al recapito che hai lasciato.", "fatto"); esito.focus(); })
      .catch(function (e) { di(e.codice ? e.message : "Il modulo in questo momento non è raggiungibile: usa «Apri in WhatsApp».", "errore"); })
      .then(function () { manda.disabled = false; });
  });
  if (!servizio) { manda.hidden = true; }
  aggiorna();
})();
