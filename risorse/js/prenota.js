/* La pagina «Prenota»: il calendario delle date libere, che cosa si può chiedere per le date scelte e la richiesta.
   Le regole di soggiorno (notti minime per periodo, giorni di arrivo, niente buchi) le decide il server: qui il
   calendario le mostra e spiega, e a ogni scelta chiede al server la conferma («cerca»).
   Senza il server la pagina resta usabile: le date si scrivono a mano e la richiesta parte su WhatsApp, scritta da
   chi visita. Tutto si costruisce con nodi veri, mai con testo trasformato in codice. */
(function () {
  "use strict";
  var radice = document.querySelector("[data-prenota]");
  if (!radice || !window.Prenotazioni) { return; }
  var servizio = window.Prenotazioni;
  var MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  var GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];
  var SETTIMANA = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
  var modulo = radice.querySelector("[data-prenota-modulo]"), scelta = radice.querySelector("[data-alloggi]");
  var calendario = radice.querySelector("[data-calendario]"), mesiNodo = radice.querySelector("[data-mesi]"), avviso = radice.querySelector("[data-prenota-avviso]");
  var riepilogo = radice.querySelector("[data-riepilogo]"), esito = radice.querySelector("[data-prenota-esito]"), whatsapp = radice.querySelector("[data-prenota-whatsapp]");
  var prova = radice.querySelector("[data-di-prova]"), fatta = document.querySelector("[data-prenota-fatta]"), guida = radice.querySelector("[data-calendario-guida]");
  var risultati = document.querySelector("[data-risultati]"), notaRegole = radice.querySelector("[data-regole-nota]");
  var stato = { alloggi: [], alloggio: null, oggi: "", finoA: "", anno: 0, mese: 0, occupate: {}, prezzi: [], regole: [], arrivo: "", partenza: "", conServer: false, giro: 0, ricerca: null };

  function el(nome, attributi) {
    var nodo = document.createElement(nome), i, figlio;
    Object.keys(attributi || {}).forEach(function (k) {
      if (attributi[k] === false || attributi[k] === null || attributi[k] === undefined) { return; }
      if (k === "class") { nodo.className = attributi[k]; } else { nodo.setAttribute(k, attributi[k] === true ? "" : attributi[k]); }
    });
    for (i = 2; i < arguments.length; i++) {
      figlio = arguments[i];
      if (figlio === null || figlio === undefined || figlio === false) { continue; }
      nodo.appendChild(typeof figlio === "string" || typeof figlio === "number" ? document.createTextNode(String(figlio)) : figlio);
    }
    return nodo;
  }
  function svuota(nodo) { while (nodo.firstChild) { nodo.removeChild(nodo.firstChild); } return nodo; }
  function due(n) { return String(n).padStart(2, "0"); }
  function iso(anno, mese, giorno) { return anno + "-" + due(mese) + "-" + due(giorno); }
  function piuGiorni(data, n) { var p = data.split("-"); return new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n)).toISOString().slice(0, 10); }
  function notti(da, a) { return Math.round((Date.parse(a) - Date.parse(da)) / 86400000); }
  function giornoDellaSettimana(data) { return (new Date(data + "T00:00:00Z").getUTCDay() + 6) % 7; }   // 0 = lunedì
  function perEsteso(data) { var p = data.split("-"); return Number(p[2]) + " " + MESI[Number(p[1]) - 1] + " " + p[0]; }
  function breve(data) { var p = data.split("-"); return Number(p[2]) + " " + MESI[Number(p[1]) - 1]; }
  function euro(cent) { return (cent / 100).toFixed(2).replace(".", ",").replace(/,00$/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " €"; }
  function campo(nome) { return modulo.elements[nome]; }
  function alloggio() { return stato.alloggi.filter(function (a) { return a.id === stato.alloggio; })[0]; }
  function elencoGiorni(arrivi) {
    var nomi = arrivi.split("").map(function (n) { return SETTIMANA[Number(n)]; });
    return nomi.length === 1 ? nomi[0] : nomi.slice(0, -1).join(", ") + " o " + nomi[nomi.length - 1];
  }

  function di(testo, tipo) {
    esito.textContent = testo;
    esito.className = "avviso" + (tipo === "errore" ? " avviso-errore" : tipo === "fatto" ? " avviso-fatto" : "");
    esito.hidden = !testo;
  }

  /* ---------- le regole di soggiorno, come le dà il server ---------- */
  function regolaDel(giorno) {
    var adatte = stato.regole.filter(function (r) { return r.da <= giorno && giorno < r.a; });
    /* tra due periodi che si sovrappongono vale l'ultimo scritto (il numero «n» più alto), come fa il server */
    return adatte.length ? adatte.reduce(function (a, b) { return b.n > a.n ? b : a; }) : { notti_minime: 1, arrivi: "" };
  }
  function minimoDel(giorno) { var a = alloggio(); return Math.max(a ? a.notti_minime : 1, regolaDel(giorno).notti_minime); }
  /* il minimo di un soggiorno è il più alto tra quelli dei periodi che tocca (come fa il server) */
  function minimoTra(da, a) { var m = 1, g = da; while (g < a) { m = Math.max(m, minimoDel(g)); g = piuGiorni(g, 1); } return m; }
  function sipuoArrivare(giorno) {      // i giorni di arrivo valgono solo se la casa è libera il giorno prima
    var r = regolaDel(giorno);
    return !r.arrivi || r.arrivi.indexOf(String(giornoDellaSettimana(giorno))) >= 0 || Boolean(stato.occupate[piuGiorni(giorno, -1)]);
  }
  /* una notte libera tra «da» e «a»? (la partenza può cadere in un giorno occupato: quella notte non si dorme più qui) */
  function tuttoLibero(da, a) {
    var g = da;
    while (g < a) { if (stato.occupate[g]) { return false; } g = piuGiorni(g, 1); }
    return true;
  }
  function riempieUnBuco(da, a) { return Boolean(stato.occupate[piuGiorni(da, -1)] && stato.occupate[a]); }
  function totale(da, a) {
    var somma = 0, g = da, adatti, propri;
    function copre(p) { return p.da <= g && g < p.a; }
    while (g < a) {
      adatti = stato.prezzi.filter(copre);
      if (!adatti.length) { return null; }
      propri = adatti.filter(function (p) { return p.proprio; });
      somma += (propri.length ? propri : adatti).reduce(function (x, y) { return y.n > x.n ? y : x; }).prezzo_cent;   /* l'ultimo scritto */
      g = piuGiorni(g, 1);
    }
    return somma;
  }

  function messaggioWhatsApp() {
    var a = alloggio(), righe = ["Buongiorno, vorrei prenotare a U Iardino."];
    if (a) { righe.push("Appartamento: " + a.nome + "."); }
    if (stato.arrivo) { righe.push("Arrivo: " + perEsteso(stato.arrivo) + "."); }
    if (stato.partenza) { righe.push("Partenza: " + perEsteso(stato.partenza) + "."); }
    if (campo("ospiti").value) { righe.push("Ospiti: " + campo("ospiti").value + "."); }
    if (campo("nome").value.trim()) { righe.push(campo("nome").value.trim()); }
    return righe.join("\n");
  }

  function aggiornaRiepilogo() {
    var a = alloggio(), n, somma, testo;
    whatsapp.href = servizio.dati.whatsapp + "?text=" + encodeURIComponent(messaggioWhatsApp());
    if (!stato.arrivo || !stato.partenza || stato.partenza <= stato.arrivo) {
      riepilogo.textContent = stato.arrivo ? "Arrivo il " + perEsteso(stato.arrivo) + ": ora scegli il giorno di partenza." : "Scegli il giorno di arrivo e quello di partenza.";
      return;
    }
    n = notti(stato.arrivo, stato.partenza);
    testo = (a ? a.nome + ": " : "") + "dal " + perEsteso(stato.arrivo) + " al " + perEsteso(stato.partenza) + ", " + n + (n === 1 ? " notte" : " notti") + ". ";
    somma = stato.conServer ? totale(stato.arrivo, stato.partenza) : null;
    testo += somma === null ? "Il prezzo te lo scriviamo noi nella risposta, prima di confermare." : "Totale indicativo: " + euro(somma) + ". Te lo confermiamo noi nella risposta.";
    riepilogo.textContent = testo;
  }

  /* ---------- che cosa si può chiedere per le date scelte ---------- */
  function mostraRisultati(r) {
    stato.ricerca = r;
    svuota(risultati);
    var n = r.alloggi.length ? r.alloggi[0].notti : 0, elenco = el("div", { class: "risultati-elenco" }), liberi = 0;
    r.alloggi.forEach(function (a) {
      var scelto = a.id === stato.alloggio, carta = el("article", { class: "risultato" + (scelto ? " scelto" : "") }), bottone;
      carta.appendChild(el("p", { class: "risultato-nome" }, a.nome));
      carta.appendChild(el("p", { class: "piccolo" }, "Fino a " + a.ospiti_max + " ospiti"));
      if (a.disponibile) {
        liberi += 1;
        carta.appendChild(el("span", { class: "risultato-stato libero" }, a.riempie_un_buco ? "Libero proprio per queste date" : "Libero"));
        carta.appendChild(el("p", { class: "risultato-prezzo" }, a.totale_cent === null || a.totale_cent === undefined ? "Prezzo su richiesta" : euro(a.totale_cent),
          el("small", {}, a.totale_cent === null || a.totale_cent === undefined ? "te lo scriviamo noi nella risposta" : "totale indicativo per " + n + (n === 1 ? " notte" : " notti") + ", circa " + euro(Math.round(a.totale_cent / n)) + " a notte")));
        bottone = el("button", { class: "btn " + (scelto ? "btn-secondario" : "btn-primario"), type: "button", "data-scegli": a.id, "aria-pressed": scelto ? "true" : "false" }, scelto ? "Scelto: completa la richiesta qui sotto" : "Scegli questo");
        carta.appendChild(bottone);
      } else {
        carta.appendChild(el("span", { class: "risultato-stato no" }, a.occupato ? "Occupato in queste date" : "Non in queste date"));
        carta.appendChild(el("p", { class: "piccolo" }, a.motivo));
      }
      elenco.appendChild(carta);
    });
    risultati.appendChild(el("p", { class: "risultati-titolo" }, "Dal " + breve(r.arrivo) + " al " + perEsteso(r.partenza) + ", " + r.ospiti + (r.ospiti === 1 ? " ospite" : " ospiti") + ": "
      + (liberi ? (liberi === 1 ? "un appartamento libero" : liberi + " appartamenti liberi") : "niente di libero così com'è")));
    risultati.appendChild(elenco);
    if (!liberi) { risultati.appendChild(el("p", { class: "piccolo" }, "Sposta le date sul calendario qui sotto, oppure scrivici su WhatsApp: una soluzione spesso si trova.")); }
    risultati.hidden = false;
    /* se l'appartamento scelto non va e un altro sì, lo si dice accanto al modulo */
    var mio = r.alloggi.filter(function (a) { return a.id === stato.alloggio; })[0];
    if (mio && !mio.disponibile) { di(mio.motivo, "info"); } else if (!esito.hidden && esito.className === "avviso") { di(""); }
  }
  function verifica() {
    if (!stato.conServer || !stato.arrivo || !stato.partenza || stato.partenza <= stato.arrivo) { risultati.hidden = true; stato.ricerca = null; return Promise.resolve(); }
    var giro = ++stato.giro;
    return servizio.chiedi("GET", "/cerca?arrivo=" + stato.arrivo + "&partenza=" + stato.partenza + "&ospiti=" + encodeURIComponent(campo("ospiti").value || "2"))
      .then(function (r) { if (giro === stato.giro) { mostraRisultati(r); } })
      .catch(function (e) { if (giro === stato.giro) { risultati.hidden = true; if (e.codice) { di(e.message, "info"); } } });
  }

  function scegli(giorno) {
    if (!stato.arrivo || stato.partenza || giorno <= stato.arrivo) { stato.arrivo = giorno; stato.partenza = ""; } else { stato.partenza = giorno; }
    campo("arrivo").value = stato.arrivo;
    campo("partenza").value = stato.partenza;
    di("");
    disegna();
    aggiornaRiepilogo();
    verifica();
    var dopo = mesiNodo.querySelector('[data-giorno="' + giorno + '"]');
    if (dopo) { dopo.focus(); }
  }

  function disegnaMese(anno, mese) {
    var griglia = el("div", { class: "giorni", role: "group", "aria-label": MESI[mese - 1] + " " + anno });
    var vuoti = (new Date(Date.UTC(anno, mese - 1, 1)).getUTCDay() + 6) % 7, quanti = new Date(Date.UTC(anno, mese, 0)).getUTCDate(), g, data, nodo, classe, nome, spento, minimo;
    var inAttesaDiPartenza = Boolean(stato.arrivo && !stato.partenza);
    GIORNI.forEach(function (s) { griglia.appendChild(el("span", { class: "giorno-nome", "aria-hidden": "true" }, s)); });
    for (g = 0; g < vuoti; g++) { griglia.appendChild(el("span", { "aria-hidden": "true" })); }
    for (g = 1; g <= quanti; g++) {
      data = iso(anno, mese, g);
      classe = "giorno";
      nome = g + " " + MESI[mese - 1] + " " + anno;
      spento = false;
      if (data < stato.oggi || data >= stato.finoA) { classe += " passato"; spento = true; nome += ", non prenotabile"; }
      else if (inAttesaDiPartenza && data > stato.arrivo) {
        minimo = minimoTra(stato.arrivo, data);
        if (!tuttoLibero(stato.arrivo, data)) { classe += stato.occupate[data] ? " occupato" : " passato"; spento = true; nome += stato.occupate[data] ? ", occupato" : ", non raggiungibile da questo arrivo"; }
        else if (notti(stato.arrivo, data) < minimo && !riempieUnBuco(stato.arrivo, data)) { classe += " passato"; spento = true; nome += ", in questo periodo il soggiorno minimo è di " + minimo + " notti"; }
        else { nome += ", scegli come partenza"; }
      } else if (stato.occupate[data]) { classe += " occupato"; spento = true; nome += ", occupato"; }
      else if (!sipuoArrivare(data)) { classe += " passato"; spento = true; nome += ", in questo periodo si arriva di " + elencoGiorni(regolaDel(data).arrivi); }
      else { nome += ", libero"; }
      if (data === stato.arrivo) { classe += " scelto"; nome = "Arrivo: " + nome; }
      if (data === stato.partenza) { classe += " scelto"; nome = "Partenza: " + nome; }
      if (stato.arrivo && stato.partenza && data > stato.arrivo && data < stato.partenza) { classe += " dentro"; }
      nodo = el("button", { type: "button", class: classe, "data-giorno": data, "aria-label": nome, disabled: spento && data !== stato.arrivo && data !== stato.partenza,
        "aria-pressed": data === stato.arrivo || data === stato.partenza ? "true" : "false" }, el("span", {}, g));
      griglia.appendChild(nodo);
    }
    return el("div", { class: "mese" }, el("p", { class: "mese-nome" }, MESI[mese - 1] + " " + anno), griglia);
  }

  /* le regole dei due mesi in vista, dette a parole sotto il calendario */
  function scriviRegole(inizio, fine) {
    var frasi = [], minimoBase = alloggio() ? alloggio().notti_minime : 1;
    stato.regole.filter(function (r) { return r.da < fine && r.a > inizio; }).forEach(function (r) {
      var minimo = Math.max(minimoBase, r.notti_minime);
      if (minimo < 2 && !r.arrivi) { return; }
      frasi.push("dal " + breve(r.da) + " al " + breve(piuGiorni(r.a, -1)) + " " + (minimo > 1 ? "almeno " + minimo + " notti" : "") + (minimo > 1 && r.arrivi ? ", " : "") + (r.arrivi ? "arrivo di " + elencoGiorni(r.arrivi) : ""));
    });
    notaRegole.textContent = frasi.length ? "Per chi arriva " + frasi.join("; ") + ". Chi riempie esattamente i giorni liberi tra due prenotazioni può fermarsi anche meno." : "";
  }

  function disegna() {
    var secondo = stato.mese === 12 ? { anno: stato.anno + 1, mese: 1 } : { anno: stato.anno, mese: stato.mese + 1 };
    svuota(mesiNodo);
    mesiNodo.appendChild(disegnaMese(stato.anno, stato.mese));
    mesiNodo.appendChild(disegnaMese(secondo.anno, secondo.mese));
    var prima = calendario.querySelector('[data-sposta="-1"]'), poi = calendario.querySelector('[data-sposta="1"]');
    prima.disabled = iso(stato.anno, stato.mese, 1) <= stato.oggi.slice(0, 8) + "01";
    poi.disabled = iso(secondo.anno, secondo.mese, 28) >= stato.finoA;
    guida.textContent = stato.arrivo && !stato.partenza ? "Ora scegli il giorno di partenza." : "Scegli il giorno di arrivo, poi quello di partenza.";
    scriviRegole(iso(stato.anno, stato.mese, 1), iso(secondo.anno, secondo.mese, 28));
  }

  function carica() {
    /* si chiede anche il mese prima: serve a sapere se il giorno prima del primo del mese è occupato */
    var n = stato.anno * 12 + stato.mese - 2, da = Math.floor(n / 12) + "-" + due(n % 12 + 1);
    return servizio.chiedi("GET", "/disponibilita?alloggio=" + stato.alloggio + "&da=" + da + "&mesi=4").then(function (r) {
      stato.occupate = {};
      r.occupate.forEach(function (g) { stato.occupate[g] = true; });
      stato.prezzi = r.prezzi || [];
      stato.regole = r.regole || [];
      disegna();
      aggiornaRiepilogo();
    });
  }

  function senzaServer() {
    stato.conServer = false;
    calendario.hidden = true;
    risultati.hidden = true;
    avviso.hidden = false;
    avviso.className = "avviso";
    avviso.textContent = "Il calendario in questo momento non è raggiungibile. Scrivi le date qui accanto e mandale su WhatsApp: ti diciamo noi se sono libere.";
    modulo.querySelector("[data-manda]").hidden = true;
    whatsapp.className = "btn btn-primario";
    scelta.closest(".campo").hidden = true;
    aggiornaRiepilogo();
  }

  /* le date scritte nell'indirizzo dalla barra di ricerca: prenota/?arrivo=…&partenza=…&ospiti=… */
  function leggiIndirizzo() {
    var domanda = new URLSearchParams(window.location.search), a = domanda.get("arrivo") || "", p = domanda.get("partenza") || "", o = domanda.get("ospiti") || "";
    var data = /^\d{4}-\d{2}-\d{2}$/;
    if (/^[1-9]$|^1\d$|^20$/.test(o)) { campo("ospiti").value = o; }
    if (data.test(a) && a >= stato.oggi && a < stato.finoA) {
      stato.arrivo = a;
      campo("arrivo").value = a;
      stato.anno = Number(a.slice(0, 4));
      stato.mese = Number(a.slice(5, 7));
      if (data.test(p) && p > a) { stato.partenza = p; campo("partenza").value = p; }
    }
  }

  function avvia() {
    servizio.chiedi("GET", "/alloggi").then(function (r) {
      if (!r.alloggi.length) { throw new Error("nessun alloggio"); }
      stato.conServer = true;
      stato.alloggi = r.alloggi;
      stato.oggi = r.oggi;
      stato.finoA = r.fino_a;
      stato.anno = Number(r.oggi.slice(0, 4));
      stato.mese = Number(r.oggi.slice(5, 7));
      svuota(scelta);
      r.alloggi.forEach(function (a) { scelta.appendChild(el("option", { value: a.id }, a.nome + " · fino a " + a.ospiti_max + " ospiti")); });
      stato.alloggio = r.alloggi[0].id;
      scelta.closest(".campo").hidden = r.alloggi.length < 2;
      campo("arrivo").min = r.oggi;
      campo("partenza").min = piuGiorni(r.oggi, 1);
      prova.hidden = !r.di_prova;
      avviso.hidden = true;
      calendario.hidden = false;
      leggiIndirizzo();
      return carica().then(function () {
        return verifica().then(function () {
          /* chi arriva dalla barra con date buone trova già scelto il primo appartamento libero */
          var liberi = stato.ricerca ? stato.ricerca.alloggi.filter(function (a) { return a.disponibile; }) : [];
          if (liberi.length && !liberi.some(function (a) { return a.id === stato.alloggio; })) { cambiaAlloggio(liberi[0].id); }
        });
      });
    }).catch(senzaServer);
  }

  function cambiaAlloggio(ident) {
    stato.alloggio = ident;
    scelta.value = String(ident);
    return carica().then(function () { if (stato.ricerca) { mostraRisultati(stato.ricerca); } }).catch(senzaServer);
  }

  /* ---------- lo stato di una richiesta già mandata: prenota/?richiesta=CODICE#chiave ---------- */
  function mostraStato(codice, chiave) {
    var nomi = { in_attesa: "In attesa della nostra risposta", confermata: "Confermata", rifiutata: "Non confermata", annullata: "Annullata" };
    var riquadro = document.querySelector("[data-prenota-stato]");
    servizio.chiedi("GET", "/richieste/" + encodeURIComponent(codice), undefined, { "X-Chiave": chiave }).then(function (r) {
      riquadro.className = "avviso" + (r.stato === "confermata" ? " avviso-fatto" : r.stato === "in_attesa" ? "" : " avviso-errore");
      svuota(riquadro).appendChild(el("span", {}, el("strong", {}, "Richiesta " + r.codice + ": " + (nomi[r.stato] || r.stato) + ". "),
        r.alloggio + ", dal " + perEsteso(r.arrivo) + " al " + perEsteso(r.partenza) + ", " + r.ospiti + (r.ospiti === 1 ? " ospite" : " ospiti") + "."
        + (r.totale_cent !== null && r.totale_cent !== undefined ? " Totale: " + euro(r.totale_cent) + "." : "") + (r.nota ? " " + r.nota : "")));
      riquadro.hidden = false;
    }).catch(function (e) {
      riquadro.className = "avviso avviso-errore";
      riquadro.textContent = e.message;
      riquadro.hidden = false;
    });
  }

  /* ---------- comandi ---------- */
  mesiNodo.addEventListener("click", function (evento) {
    var b = evento.target.closest("[data-giorno]");
    if (b && !b.disabled) { scegli(b.getAttribute("data-giorno")); }
  });
  calendario.addEventListener("click", function (evento) {
    var b = evento.target.closest("[data-sposta]"), n;
    if (!b || b.disabled) { return; }
    n = stato.anno * 12 + stato.mese - 1 + Number(b.getAttribute("data-sposta"));
    stato.anno = Math.floor(n / 12);
    stato.mese = n % 12 + 1;
    carica().catch(senzaServer);
  });
  risultati.addEventListener("click", function (evento) {
    var b = evento.target.closest("[data-scegli]");
    if (!b) { return; }
    cambiaAlloggio(Number(b.getAttribute("data-scegli"))).then(function () {
      modulo.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      campo("nome").focus({ preventScroll: true });
    });
  });
  scelta.addEventListener("change", function () { cambiaAlloggio(Number(scelta.value)).then(verifica); });
  modulo.addEventListener("input", function (evento) {
    if (evento.target.name === "arrivo" || evento.target.name === "partenza") {
      stato.arrivo = campo("arrivo").value;
      stato.partenza = campo("partenza").value;
      if (stato.conServer && stato.arrivo) {
        stato.anno = Number(stato.arrivo.slice(0, 4)); stato.mese = Number(stato.arrivo.slice(5, 7));
        carica().catch(senzaServer);
      }
      verifica();
    }
    if (evento.target.name === "ospiti") { verifica(); }
    aggiornaRiepilogo();
  });
  modulo.addEventListener("submit", function (evento) {
    evento.preventDefault();
    if (!stato.conServer) { return; }
    if (!stato.arrivo || !stato.partenza) { di("Scegli sul calendario il giorno di arrivo e quello di partenza.", "errore"); return; }
    if (!campo("consenso").checked) { di("Per mandare la richiesta serve il tuo consenso all'uso dei dati per risponderti.", "errore"); campo("consenso").focus(); return; }
    var bottone = modulo.querySelector("[data-manda]");
    bottone.disabled = true;
    servizio.chiedi("POST", "/richieste", { alloggio: stato.alloggio, arrivo: stato.arrivo, partenza: stato.partenza, ospiti: Number(campo("ospiti").value), nome: campo("nome").value,
      email: campo("email").value, telefono: campo("telefono").value, messaggio: campo("messaggio").value, consenso: campo("consenso").checked, sito_web: campo("sito_web").value })
      .then(function (r) {
        var indirizzo = new URL(window.location.href);
        indirizzo.search = "?richiesta=" + r.codice;
        indirizzo.hash = r.chiave;
        fatta.querySelector("[data-fatta-codice]").textContent = r.codice;
        fatta.querySelector("[data-fatta-collegamento]").href = indirizzo.href;
        fatta.querySelector("[data-fatta-whatsapp]").href = servizio.dati.whatsapp + "?text=" + encodeURIComponent("Buongiorno, ho appena mandato dal sito la richiesta " + r.codice + " per U Iardino: dal " + perEsteso(stato.arrivo) + " al " + perEsteso(stato.partenza) + ".");
        radice.hidden = true;
        risultati.hidden = true;
        fatta.hidden = false;
        fatta.querySelector("h2").focus();
      })
      .catch(function (e) {
        di(e.message, "errore");
        if (e.campo && campo(e.campo) && campo(e.campo).focus) { campo(e.campo).focus(); }
        if (e.codice === 409) { stato.arrivo = ""; stato.partenza = ""; campo("arrivo").value = ""; campo("partenza").value = ""; risultati.hidden = true; carica().catch(senzaServer); }
      })
      .then(function () { bottone.disabled = false; });
  });

  var parametri = new URLSearchParams(window.location.search);
  if (parametri.get("richiesta") && window.location.hash.length > 1) { mostraStato(parametri.get("richiesta"), window.location.hash.slice(1)); }
  aggiornaRiepilogo();
  avvia();
})();
