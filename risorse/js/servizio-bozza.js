/* SOLO PER LA BOZZA SU UN LINK PUBBLICO. Nel sito vero questo file non c'è: al suo posto c'è servizio.js, che parla con
   il server delle prenotazioni. Una bozza è fatta di soli file e un server non ce l'ha: perché chi la guarda veda il
   calendario com'è davvero, qui le stesse domande trovano risposta nel listino e nelle regole scritti nella pagina
   dalla costruzione (python3 costruisci.py --bozza). Nessuna notte risulta occupata, niente parte, niente viene
   salvato, niente esce da questa pagina: le richieste e i messaggi si fermano qui con un avviso che lo dice.
   Le regole vere (buchi tra due prenotazioni, date già prese) le applica solo il server: questa è una dimostrazione. */
(function () {
  "use strict";
  var nodo = document.getElementById("dati-prenotazioni");
  if (!nodo) { return; }
  var dati = JSON.parse(nodo.textContent), mostra = dati.mostra || { alloggi: [], prezzi: {}, regole: [] };
  var SETTIMANA = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
  var DATA = /^\d{4}-\d{2}-\d{2}$/;
  var FERMA = "Questa è una bozza del sito: da qui la richiesta non parte ancora. Per ora scrivici su WhatsApp.";

  function due(n) { return String(n).padStart(2, "0"); }
  function oggi() { var d = new Date(); return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()); }
  function finoA() { var d = new Date(), mesi = d.getFullYear() * 12 + d.getMonth() + 18; return Math.floor(mesi / 12) + "-" + due(mesi % 12 + 1) + "-01"; }
  function piuGiorni(data, n) { var p = data.split("-"); return new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n)).toISOString().slice(0, 10); }
  function notti(da, a) { return Math.round((Date.parse(a) - Date.parse(da)) / 86400000); }
  function giornoDellaSettimana(data) { return (new Date(data + "T00:00:00Z").getUTCDay() + 6) % 7; }
  function elencoGiorni(arrivi) {
    var nomi = arrivi.split("").map(function (n) { return SETTIMANA[Number(n)]; });
    return nomi.length === 1 ? nomi[0] : nomi.slice(0, -1).join(", ") + " o " + nomi[nomi.length - 1];
  }
  function ultimo(righe, giorno) {            /* tra i periodi che coprono quel giorno, l'ultimo scritto */
    var adatti = righe.filter(function (r) { return r.da <= giorno && giorno < r.a; });
    return adatti.length ? adatti.reduce(function (a, b) { return b.n > a.n ? b : a; }) : null;
  }
  function regolaDel(giorno) { return ultimo(mostra.regole, giorno) || { notti_minime: 1, arrivi: "" }; }
  function totale(alloggio, da, a) {
    var somma = 0, g = da, prezzo;
    while (g < a) {
      prezzo = ultimo(mostra.prezzi[String(alloggio)] || [], g);
      if (!prezzo) { return null; }
      somma += prezzo.prezzo_cent;
      g = piuGiorni(g, 1);
    }
    return somma;
  }
  function esamina(a, arrivo, partenza, ospiti) {
    var n = notti(arrivo, partenza), voce = { id: a.id, nome: a.nome, ospiti_max: a.ospiti_max, notti: n }, minimo = a.notti_minime, g = arrivo, regola = regolaDel(arrivo);
    function no(motivo) { voce.disponibile = false; voce.motivo = motivo; voce.occupato = false; return voce; }
    if (arrivo < oggi()) { return no("La data di arrivo è già passata."); }
    if (partenza > finoA()) { return no("Per date così lontane scrivici direttamente."); }
    if (n > 60) { return no("Per un soggiorno così lungo scrivici direttamente."); }
    if (ospiti > a.ospiti_max) { return no("Questo appartamento accoglie al massimo " + a.ospiti_max + " ospiti."); }
    while (g < partenza) { minimo = Math.max(minimo, regolaDel(g).notti_minime); g = piuGiorni(g, 1); }
    if (n < minimo) { return no("In questo periodo il soggiorno minimo è di " + minimo + " notti. Per un soggiorno più corto scrivici: se si libera un posto adatto te lo diciamo."); }
    if (regola.arrivi && regola.arrivi.indexOf(String(giornoDellaSettimana(arrivo))) < 0) {
      return no("In questo periodo si arriva di " + elencoGiorni(regola.arrivi) + ", i giorni dei voli diretti. Per un altro giorno scrivici.");
    }
    voce.disponibile = true;
    voce.totale_cent = totale(a.id, arrivo, partenza);
    voce.riempie_un_buco = false;
    return voce;
  }
  function rifiuto(testo, codice, campo) {
    var errore = new Error(testo);
    errore.codice = codice;
    errore.campo = campo || "";
    return Promise.reject(errore);
  }
  function chiedi(metodo, percorso) {
    var parti = percorso.split("?"), dove = parti[0], domanda = new URLSearchParams(parti[1] || ""), alloggio, arrivo, partenza, ospiti, m, anno, mese, fine;
    if (metodo !== "GET") { return rifiuto(FERMA, 503); }
    if (dove === "/alloggi") {
      return Promise.resolve({ alloggi: mostra.alloggi, oggi: oggi(), fino_a: finoA(), di_prova: true });
    }
    if (dove === "/disponibilita") {
      alloggio = mostra.alloggi.filter(function (a) { return String(a.id) === domanda.get("alloggio"); })[0];
      if (!alloggio) { return rifiuto("Questo appartamento non c'è.", 404, "alloggio"); }
      m = /^(\d{4})-(\d{2})$/.exec(domanda.get("da") || "") || [0, oggi().slice(0, 4), oggi().slice(5, 7)];
      anno = Number(m[1]);
      mese = Number(m[2]);
      fine = anno * 12 + mese - 1 + Math.min(Math.max(Number(domanda.get("mesi")) || 3, 1), 12);
      return Promise.resolve({ alloggio: alloggio.id, da: anno + "-" + due(mese) + "-01", a: Math.floor(fine / 12) + "-" + due(fine % 12 + 1) + "-01", occupate: [],
        prezzi: mostra.prezzi[String(alloggio.id)] || [], regole: mostra.regole, notti_minime: alloggio.notti_minime });
    }
    if (dove === "/cerca") {
      arrivo = domanda.get("arrivo") || "";
      partenza = domanda.get("partenza") || "";
      ospiti = Number(domanda.get("ospiti") || "2");
      if (!DATA.test(arrivo)) { return rifiuto("Scegli una data valida.", 400, "arrivo"); }
      if (!DATA.test(partenza)) { return rifiuto("Scegli una data valida.", 400, "partenza"); }
      if (partenza <= arrivo) { return rifiuto("La partenza deve venire dopo l'arrivo.", 400, "partenza"); }
      if (!(ospiti >= 1 && ospiti <= 20)) { return rifiuto("Il numero di ospiti deve stare tra 1 e 20.", 400, "ospiti"); }
      return Promise.resolve({ arrivo: arrivo, partenza: partenza, ospiti: ospiti, alloggi: mostra.alloggi.map(function (a) { return esamina(a, arrivo, partenza, ospiti); }) });
    }
    return rifiuto("Non troviamo questa richiesta: in una bozza le richieste non vengono salvate.", 404);
  }
  window.Prenotazioni = { dati: dati, chiedi: chiedi };
})();
