// Gesti di pagina: posto, modulo scritto, doppio invio, gettone. Un piccolo server finto: moduli POST, reindirizzamenti,
// errori 422 e 500, invii senza risposta, sessione scaduta. Il browser è quello di aiuto.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { RADICE, avvia, misure } = require("./aiuto");

const stato = {};
function azzera() {
  Object.assign(stato, { utente: "7", salva: "ok", titolo: "", riga: "1", ricevuti: [], trattieni: false, attributi: "", spento: false, lento: 0, votata: "", sposta: false, ordine: [1, 2, 3],
    dati: { v: 1, titolo: "T", nota: "vecchia", scelta: "0" }, errore: "", codice: 409, segno: 'data-rimetti="no"', conflitti: 0, cache: false, lette: [], completa: false });
}

const pagina = (corpo, { utente = stato.utente, attributi = stato.attributi, testa = "" } = {}) => `<!doctype html><html lang="it" ${attributi}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,">
<link rel="stylesheet" href="/pindot/tema.css"><link rel="stylesheet" href="/pindot/pindot.css">
${testa}<script src="/pindot/pindot.js" defer></script><script src="/pindot/gesti.js" defer></script><title>Prova</title></head>
<body${utente ? ` data-utente="${utente}"` : ""}><main>${corpo}</main></body></html>`;

const alto = (n) => `<div style="height:${n}px"></div>`;

function lista(q) {
  const acceso = q.get("acceso") === "1";
  const voti = [1, 2, 3].map((n) => `<form method="post" action="/voto"><input type="hidden" name="riga" value="${n}"><button class="btn" name="voto" value="si">Va bene ${n}</button></form>`).join("");
  return pagina(`${alto(700)}
    <div class="chips" data-stessa><a id="filtro" href="?stato=aperte"><span>Aperte</span></a>
      <a href="?acceso=${acceso ? 0 : 1}"><span>Solo mie</span></a></div>
    <div data-stessa><a class="btn" href="?mese=${Number(q.get("mese") || 1) + 1}" aria-label="Mese successivo"><svg class="ic ic-media" aria-hidden="true"><use href="/pindot/icone.svg#chevron-right"/></svg></a></div>
    <a id="ancora" data-stessa href="?a=1#riga-20">Vai alla riga 20</a>
    <a id="altra" href="/modulo">Altra schermata</a>
    <form action="/lista" method="get"><input class="inp" name="q" value="${q.get("q") || ""}" placeholder="Cerca"></form>
    ${voti}
    <div id="classifica">${[1, 2, 3].sort((a, b) => (String(b) === stato.votata) - (String(a) === stato.votata)).map((n) => `<form method="post" action="/voto"><input type="hidden" name="proposta" value="${n}"><input type="hidden" name="csrf" value="${Math.random()}" data-cambia><button class="btn">Vota</button></form>`).join("")}</div>
    ${q.get("punto") ? "<div autofocus>Da qui</div>" : ""}
    <button type="button" class="btn" data-foglio="f">Modifica</button>
    <dialog class="foglio" id="f" aria-label="Modifica"><form method="post" action="/voto"><button class="btn" name="voto" value="salva">Salva</button></form></dialog>
    ${q.get("auto") ? '<button class="btn" autofocus>Già a fuoco</button>' : ""}
    <div class="viste" data-viste aria-label="Sezioni"><a href="#uno">Uno</a><a href="#più">Due</a></div>
    <section id="uno">${alto(400)}</section>
    <section id="più"><a id="nel-due" data-stessa href="?f=2#più">Filtra il due</a>${alto(400)}<form method="post" action="/voto#più"><button class="btn" name="voto" value="due">Voto del due</button></form></section>
    <p id="riga-20" style="margin-top:900px">Riga 20</p>${alto(1600)}`, q.get("auto") ? { testa: '<script src="/sfoca.js" defer></script>' } : {});
}

// il modulo: testo, area, scelte, password, file, escluso, nascosti, e uno dentro una finestra
function modulo({ eco = {}, errori = false } = {}) {
  return pagina(`${alto(300)}
    <form id="m" method="post" action="/salva" autocomplete="off"${errori ? " data-errori" : ""}>
      ${errori ? '<div class="err blocco" tabindex="-1" role="group" aria-label="Errori" autofocus><ul><li><a href="#t">Titolo già usato.</a></li></ul></div>' : ""}
      <input type="hidden" name="riga" value="${stato.riga}">
      <input type="hidden" name="csrf" value="${Math.random()}" data-cambia>
      <input type="hidden" name="versione" value="${stato.titolo ? 2 : 1}" data-rimetti>
      <input class="inp" id="t" name="titolo" value="${eco.titolo ?? stato.titolo}" aria-label="Titolo"${errori ? ' aria-invalid="true" aria-describedby="t-e"' : ""}>
      ${errori ? '<span class="err" id="t-e"><span class="sr">Errore: </span>Titolo già usato.</span>' : ""}
      <input class="inp" name="nota" value="${eco.nota ?? ""}" aria-label="Nota">
      ${stato.spento ? '<label><input type="checkbox" name="altro" value="1"> Altro</label><input class="inp" name="quale" aria-label="Quale" disabled><input type="hidden" name="voce" value="v" disabled>' : ""}
      <textarea class="inp" name="testo" aria-label="Testo"></textarea>
      <select class="inp" name="sede" aria-label="Sede"><option value="a">A</option><option value="b">B</option></select>
      <label><input type="checkbox" name="soci" value="1"> Soci</label>
      <label><input type="radio" name="turno" value="m" checked> Mattina</label><label><input type="radio" name="turno" value="s"> Sera</label>
      <input class="inp" type="password" name="chiave" aria-label="Password">
      <input class="inp" name="mostrata" autocomplete="current-password" aria-label="Password mostrata">
      <input class="inp" name="escluso" data-non-salvare aria-label="Escluso">
      <input type="file" name="allegato" aria-label="Allegato">
      <details><summary>Altro</summary><input class="inp" name="chiuso" aria-label="Chiuso"></details>
      <button class="btn" name="come" value="salva">Salva</button><button class="btn" name="come" value="bozza">Bozza</button>
    </form>
    <button type="button" class="btn" data-foglio="f">Nuovo</button>
    <dialog class="foglio" id="f" aria-label="Nuovo"><form method="post" action="/salva?in=finestra" autocomplete="off">
      <input class="inp" name="nome" value="${eco.nome ?? ""}" aria-label="Nome"><button type="button" class="btn" data-chiudi>Chiudi</button><button class="btn">Crea</button></form></dialog>
    <form id="solo-voto" method="post" action="/voto"><button class="btn">Vota</button></form>
    <a id="via" href="/fatto">Altrove</a>`);
}

// la scheda con la versione: il server salva solo chi ha quella di adesso, se no risponde con quella nuova
function scheda(segno = "data-rimetti", attributi = "") {
  const d = stato.dati;
  return pagina(`<form id="m" method="post" action="/scheda"${stato.completa ? "" : ' autocomplete="off"'}>
    <input type="hidden" name="versione" value="${d.v}" ${segno}><input type="hidden" name="scelta" value="${d.scelta}" data-rimetti>
    <input name="titolo" value="${d.titolo}" aria-label="Titolo"><input name="nota" value="${d.nota}" aria-label="Nota">${d.quando ? `<input type="datetime-local" name="quando" value="${d.quando}" aria-label="Quando">` : ""}${d.sede ? `<select name="sede" aria-label="Sede">${["a", "b"].map((x) => `<option${x === d.sede ? " selected" : ""}>${x}</option>`).join("")}</select>` : ""}
    <button value="salva">Salva</button></form>`, { attributi });
}

function banco() {
  return pagina(`
    <form id="f" method="post" action="/salva"><input class="inp" name="nome" aria-label="Nome" required>
      <button class="btn" name="come" value="salva">Salva</button><button class="btn" name="come" value="altro">Altro</button></form>
    <form id="nuova" method="post" action="/salva" target="_blank"><button class="btn">Scheda nuova</button></form>
    <form id="scarica" method="post" action="/scarica" data-scaricamento><button class="btn">Scarica</button></form>
    <form id="scarica-b" method="post" action="/scarica"><button class="btn" data-scaricamento>Scarica dal pulsante</button></form>
    <form id="chiede" method="get" action="/banco"><button class="btn">Cerca</button></form>
    <form id="conferma" method="post" action="/salva"><button class="btn pericolo" data-conferma="Sì, elimina">Elimina</button></form>
    <dialog class="foglio" id="d" aria-label="Invio"><form id="dentro" method="post" action="/salva"><button class="btn">Invia</button></form>
      <form method="dialog"><button class="btn">Chiudi</button></form></dialog>
    <form id="segreta" method="post" action="/salva"><input class="inp" type="password" name="p" aria-label="Password"><input class="inp" name="n" aria-label="Utenza"><button class="btn">Entra</button></form>`);
}

// finestre col loro comando dentro un pannello, una sezione, un riquadro
function finestre(eco = {}) {
  const finestra = (id) => `<button type="button" class="btn" data-foglio="${id}">Apri ${id}</button>
    <dialog class="foglio" id="${id}" aria-label="${id}"><form method="post" action="/salva?f=${id}" autocomplete="off">
      <input class="inp" name="${id}-nome" value="${eco[id + "-nome"] ?? ""}" aria-label="Nome"><button class="btn">Salva</button></form></dialog>`;
  return pagina(`<nav class="viste" data-viste aria-label="Parti"><a href="#a1">Uno</a><a href="#a2">Due</a></nav>
    <section id="a1"><details><summary>Sezione</summary>${finestra("fs")}</details>
      <button type="button" class="btn" popovertarget="r">Riquadro</button><div class="riquadro" id="r" popover aria-label="Riquadro">${finestra("fr")}</div></section>
    <section id="a2">${finestra("fl")}</section>`);
}

// il riquadro dei filtri e una sezione: al ritorno sono chiusi
const filtri = () => pagina(`${alto(700)}<dialog class="foglio" id="fp" aria-label="Prima"><form method="get"><button class="btn" name="ok" value="3">Va</button><button type="button" class="btn" data-chiudi command="close" commandfor="fp">Annulla</button></form></dialog><button type="button" class="btn" data-foglio="fp">Prima</button><button type="button" class="btn" popovertarget="r1">Filtri</button>
  <div class="riquadro" id="r1" popover aria-label="Filtri"><button type="button" class="btn" popovertarget="r1" popovertargetaction="hide">Chiudi</button><button type="button" class="btn" data-foglio="fr1">Altri filtri</button>
    <form method="get"><input class="inp" name="nome" aria-label="Nome"><button class="btn">Applica</button></form></div>
  <details class="sezione"><summary>Sezione</summary><a data-stessa href="?s=1">Dentro</a>
    <button type="button" class="btn" data-foglio="fs">Nuovo</button>
    <dialog class="foglio" id="fs" aria-label="Nuovo"><form method="get"><button class="btn" name="ok" value="1">Va</button></form></dialog></details><dialog class="foglio" id="fr1" aria-label="Altri filtri"><form method="get"><button class="btn" name="ok" value="2">Va</button></form></dialog>${alto(1600)}`);

const righe = () => pagina([1, 2].map((n) => `<form method="post" action="/voto"><input type="hidden" name="riga" value="${n}"><button class="btn" id="v${n}" name="si" value="1">Vado</button><button class="btn" id="n${n}" name="si" value="0">No</button></form>`).join(""));

// elenchi che cambiano ordine o voci, e due caselle con lo stesso valore
const scelte = () => pagina(`<form id="s" method="post" action="/salva" autocomplete="off">
  ${stato.ordine.map((n) => `<label><input type="checkbox" name="socio" value="${n}"> Socio ${n}</label><label><input type="radio" name="data" value="d${n}"> Data ${n}</label>`).join("")}
  <select name="m" multiple aria-label="Più voci">${stato.ordine.map((n) => `<option value="${n}">${n}</option>`).join("")}</select>
  <label><input type="checkbox" name="presente"> Primo</label><label><input type="checkbox" name="presente"> Secondo</label>
  <button class="btn">Salva</button></form>`);

const PAGINE = {
  "/finestre": () => [200, finestre()],
  "/filtri": () => [200, filtri()],
  "/righe": () => [200, righe()],
  "/scelte": () => [200, scelte()],
  "/lista": (q) => [200, lista(q)],
  "/modulo": () => [200, modulo()],
  "/banco": () => [200, banco()],
  "/scheda": () => [200, scheda()],
  "/solo-voto": () => [200, pagina('<form id="v" method="post" action="/voto-scheda"><button>Voto</button></form>')],
  "/accesso": () => [200, pagina("<h1>Accesso</h1><form method=\"post\" action=\"/entra\"><input name=\"email\" aria-label=\"Email\"><button class=\"btn\">Entra</button></form>", { utente: "" })],
  "/fatto": () => [200, pagina("<h1>Fatto</h1>")],
  "/guasto": () => [500, pagina("<h1>Guasto</h1>")],
  "/non-inviato": () => [200, pagina("<h1>Senza rete</h1>", { attributi: "data-non-inviato" })],
};

function rispondi(req, res, corpo) {
  const u = new URL(req.url, "http://x");
  const va = (dove) => res.writeHead(303, { location: dove }).end();
  const html = (codice, testo) => res.writeHead(codice, { "content-type": "text/html; charset=utf-8", ...(stato.cache ? {} : { "cache-control": "no-store" }) }).end(testo);
  if (req.method === "GET") stato.lette.push(req.url);
  // fa come un browser che dà l'autofocus solo dopo gli script: a quel punto nessuno ha ancora il fuoco
  if (u.pathname === "/sfoca.js") return res.writeHead(200, { "content-type": "text/javascript" }).end("document.activeElement.blur()");
  if (u.pathname === "/scarica") return res.writeHead(200, { "content-type": "text/plain", "content-disposition": "attachment; filename=a.txt" }).end("a");
  if (req.method === "POST") {
    if (u.pathname === "/voto" && stato.salva === "409") return html(409, modulo());
    if (u.pathname === "/voto") return va(req.headers.referer ? new URL(req.headers.referer).pathname + new URL(req.headers.referer).search : "/lista");
    if (u.pathname === "/voto-scheda") return html(409, scheda("data-rimetti", "data-non-inviato"));
    if (u.pathname === "/scheda") {
      const f = new URLSearchParams(corpo), errore = stato.errore;
      stato.errore = "";
      if (errore === "500") return res.writeHead(500, { "content-type": "text/plain" }).end("errore");
      if (errore === "422") return html(422, scheda());
      if (errore === "eco") { // il 422 di tutti i giorni: riscrive il testo inviato
        const veri = stato.dati;
        stato.dati = { ...veri, titolo: f.get("titolo"), nota: f.get("nota") };
        const testo = scheda();
        stato.dati = veri;
        return html(422, testo);
      }
      if (Number(f.get("versione")) !== stato.dati.v) {
        stato.conflitti++;
        return html(stato.codice, scheda(stato.segno, "data-non-inviato"));
      }
      Object.assign(stato.dati, { titolo: f.get("titolo"), nota: f.get("nota"), scelta: f.get("scelta"), quando: f.get("quando"), sede: f.get("sede"), v: stato.dati.v + 1 });
      return va("/fatto");
    }
    if (stato.salva === "422-finestre") return html(422, finestre(Object.fromEntries(new URLSearchParams(corpo))));
    if (stato.salva === "422") return html(422, modulo());
    if (stato.salva === "422-errori") return html(422, modulo({ errori: true }));
    if (stato.salva === "422-riscrive") return html(422, modulo({ eco: Object.fromEntries(new URLSearchParams(corpo)) }));
    if (stato.salva === "500") return res.writeHead(500, { "content-type": "text/plain" }).end("errore");
    if (stato.salva === "scaduta") return va("/accesso");
    if (stato.salva === "senza-rete") return va("/non-inviato");
    if (stato.salva === "guasto") return va("/guasto");
    return va("/fatto");
  }
  if (u.pathname === "/banco" && stato.sposta) return res.writeHead(302, { location: "/fatto" }).end();
  if (u.pathname === "/inizio") return res.writeHead(302, { location: "/fatto" }).end();
  if (PAGINE[u.pathname]) return html(...PAGINE[u.pathname](u.searchParams));
  const file = path.join(RADICE, u.pathname);
  if (!file.startsWith(path.join(RADICE, "pindot") + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[path.extname(file)] }).end(fs.readFileSync(file));
}

let amb, server, base;
test.before(async () => {
  amb = await avvia();
  server = http.createServer((req, res) => {
    let corpo = "";
    req.on("data", (d) => { corpo += d; });
    req.on("end", () => {
      if (req.method === "POST" && req.url === "/voto") stato.votata = new URLSearchParams(corpo).get("proposta");
      if (req.method === "POST") stato.ricevuti.push({ url: req.url, corpo, campi: new URLSearchParams(corpo), testa: req.headers });
      const fai = () => rispondi(req, res, corpo);
      // un invio «in volo»: con 204 la pagina resta dov'è, e per lei il modulo è ancora partito. Una risposta mai data
      // bloccherebbe anche i comandi di Playwright
      if (req.method === "POST" && stato.trattieni) res.writeHead(204).end();
      else if (req.method === "POST" && stato.lento) setTimeout(fai, stato.lento); // la risposta arriva, ma tardi
      else fai();
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { server.closeAllConnections(); server.close(); await amb.chiudi(); });

async function apri(dove, opzioni = misure(1440), prima) {
  azzera();
  if (prima) Object.assign(stato, prima);
  const contesto = await amb.browser.newContext(opzioni);
  const page = await contesto.newPage();
  const errori = [];
  page.on("pageerror", (e) => errori.push(e.message));
  await page.goto(base + dove);
  return { page, contesto, errori };
}
const dopo = (ms = 200) => new Promise((ok) => setTimeout(ok, ms));
// aspetta la pagina che arriva dal gesto, e che il suo script abbia girato
async function gesto(page, fai) {
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), fai()]);
  await dopo(120);
}
const scorri = (page, y) => page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
const dove = (page) => page.evaluate(() => ({ y: Math.round(scrollY), a: document.activeElement === document.body ? "" : document.activeElement.textContent.trim() || document.activeElement.getAttribute("aria-label") || document.activeElement.getAttribute("name") }));
// preme un comando senza che Playwright scorra la pagina per raggiungerlo
async function tastiera(page, selettore) {
  await page.keyboard.press("Shift");
  await page.locator(selettore).evaluate((e) => e.focus({ preventScroll: true }));
  await page.keyboard.press("Enter");
}
async function puntatore(page, selettore) {
  await page.locator(selettore).evaluate((e) => {
    e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    e.click();
  });
}
const copia = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("pindot-modulo")));

// ---------- posto ----------

test("posto: filtro con la tastiera, scorrimento e fuoco dov'erano; senza aggiungere passi a Indietro", async () => {
  const { page, contesto, errori } = await apri("/lista");
  const passi = await page.evaluate(() => history.length);
  await scorri(page, 640);
  await gesto(page, () => tastiera(page, "#filtro"));
  assert.deepEqual(await dove(page), { y: 640, a: "Aperte" });
  assert.equal(await page.evaluate(() => history.length), passi);
  assert.equal(await page.evaluate(() => sessionStorage.getItem("pindot-posto")), null);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("posto: col dito torna lo scorrimento ma nessun comando prende il fuoco", async () => {
  const { page, contesto } = await apri("/lista", misure(390));
  await scorri(page, 640);
  await gesto(page, () => puntatore(page, "#filtro"));
  assert.deepEqual(await dove(page), { y: 640, a: "" });
  // nemmeno dopo aver scritto sulla tastiera del telefono e premuto «Invio»
  await page.locator("[name=q]").evaluate((c) => { c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })); c.focus({ preventScroll: true }); });
  await page.keyboard.type("abc");
  await gesto(page, () => page.keyboard.press("Enter"));
  assert.deepEqual(await dove(page), { y: 640, a: "" });
  await contesto.close();
});

test("posto: un voto (POST e ritorno) riporta il fuoco sul pulsante gemello, non sul primo", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await gesto(page, () => tastiera(page, "button:text('Va bene 2')"));
  assert.deepEqual(await dove(page), { y: 640, a: "Va bene 2" });
  await contesto.close();
});

test("posto: un comando col nome (mese successivo) e una voce che cambia indirizzo si ritrovano", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await gesto(page, () => tastiera(page, "[aria-label='Mese successivo']"));
  assert.deepEqual(await dove(page), { y: 640, a: "Mese successivo" });
  await gesto(page, () => tastiera(page, "a:has-text('Solo mie')"));
  assert.deepEqual(await dove(page), { y: 640, a: "Solo mie" });
  await contesto.close();
});

test("posto: il comando di una finestra ora chiusa lascia il fuoco a chi la apre", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await page.keyboard.press("Shift");
  await page.locator("[data-foglio=f]").evaluate((e) => { e.focus({ preventScroll: true }); e.click(); });
  await gesto(page, () => tastiera(page, "#f button"));
  assert.equal((await dove(page)).a, "Modifica");
  await contesto.close();
});

test("posto: se la pagina nuova chiede il fuoco per sé (autofocus), non lo si riporta", async () => {
  const { page, contesto } = await apri("/lista?auto=1");
  await scorri(page, 640);
  await gesto(page, () => tastiera(page, "button:text('Va bene 2')"));
  // il browser può averlo già dato (e qui tolto) o darlo dopo: in ogni caso non siamo noi a spostarlo sul voto
  assert.ok(["", "Già a fuoco"].includes((await dove(page)).a));
  await contesto.close();
});

test("posto: Invio in un campo di ricerca, fuoco di nuovo nel campo", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await page.keyboard.press("Tab");
  await page.locator("[name=q]").evaluate((c) => c.focus({ preventScroll: true }));
  await page.keyboard.type("abc");
  await gesto(page, () => page.keyboard.press("Enter"));
  assert.deepEqual(await dove(page), { y: 640, a: "q" });
  await contesto.close();
});

test("posto: Avanti e Indietro restano del browser", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await gesto(page, () => tastiera(page, "button:text('Va bene 2')"));
  await scorri(page, 900);
  await page.evaluate(() => addEventListener("unload", () => {}));
  await page.goBack();
  await dopo(250);
  assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0].type), "back_forward");
  assert.deepEqual(await dove(page), { y: 640, a: "" });
  await contesto.close();
});

test("posto: un'altra schermata parte dall'alto, anche tornando a quella di prima con un collegamento", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await gesto(page, () => puntatore(page, "#altra"));
  assert.equal((await dove(page)).y, 0);
  await page.evaluate(() => { const a = document.createElement("a"); a.href = "/lista"; a.id = "torna"; a.textContent = "Torna"; document.body.prepend(a); });
  await gesto(page, () => puntatore(page, "#torna"));
  assert.equal((await dove(page)).y, 0);
  await contesto.close();
});

test("posto: un #ancora vero porta dove dice; lo stesso # di prima, non chiesto dal gesto, non sposta", async () => {
  const { page, contesto } = await apri("/lista");
  await scorri(page, 640);
  await gesto(page, () => puntatore(page, "#ancora"));
  const y = (await dove(page)).y;
  assert.ok(y > 1500, `y ${y}`);
  await scorri(page, 640);
  await gesto(page, () => puntatore(page, "button:text('Va bene 2')"));
  assert.equal(await page.evaluate(() => location.hash), "");
  assert.equal((await dove(page)).y, 640);
  await page.evaluate(() => history.replaceState(null, "", "#riga-20"));
  await page.evaluate(() => { for (const f of document.querySelectorAll("form[action='/voto']")) f.setAttribute("action", "/voto#riga-20"); });
  await scorri(page, 640);
  await gesto(page, () => puntatore(page, "button:text('Va bene 2')"));
  assert.ok((await dove(page)).y > 1500, "il gesto chiede l'ancora");
  await contesto.close();
});

test("posto: con le linguette il # resta della linguetta, lo scorrimento torna e la cronologia non si tocca", async () => {
  const { page, contesto, errori } = await apri("/lista");
  await page.locator(".viste a[href='#più']").click();
  await scorri(page, 1300);
  await gesto(page, () => puntatore(page, "#nel-due"));
  assert.equal((await dove(page)).y, 1300);
  assert.deepEqual(await page.evaluate(() => [decodeURIComponent(location.hash), document.getElementById("più").hidden, history.state.pindotViste]), ["#più", false, ["più"]]);
  await scorri(page, 1350);
  await gesto(page, () => puntatore(page, "button:text('Voto del due')"));
  assert.equal((await dove(page)).y, 1350);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("posto: con le linguette il fuoco torna sul comando anche se l'indirizzo ha il #, e Invio va ancora", async () => {
  // «Uno» non ha niente da toccare: lì il pannello prende il fuoco, e il browser glielo darebbe andando al #
  for (const linguetta of ["più", "uno"]) {
    const { page, contesto, errori } = await apri("/lista");
    await page.locator(".viste a[href='#più']").click(); // «Uno» parte aperta: da «Due» ci si torna, e il # c'è
    await page.locator(`.viste a[href='#${linguetta}']`).click();
    for (const mese of [2, 3]) {
      await scorri(page, 640);
      await gesto(page, () => (mese === 2 ? tastiera(page, "[aria-label='Mese successivo']") : page.keyboard.press("Enter")));
      assert.deepEqual(await dove(page), { y: 640, a: "Mese successivo" }, `${linguetta} ${mese}`);
      assert.equal(await page.evaluate(() => decodeURIComponent(location.search + location.hash)), `?mese=${mese}#${linguetta}`);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("posto: righe con le stesse parole che cambiano ordine, il fuoco segue quella votata", async () => {
  const { page, contesto } = await apri("/lista");
  await gesto(page, () => tastiera(page, "#classifica form:nth-child(2) button"));
  assert.equal(await page.evaluate(() => document.activeElement.form.elements.proposta.value), "2");
  await contesto.close();
});

test("posto: una pagina d'errore o con un suo autofocus non si riporta dov'era la prima", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "422" });
  await page.evaluate(() => document.getElementById("m").setAttribute("action", "/modulo"));
  await scorri(page, 200);
  await gesto(page, () => puntatore(page, "#m [value=salva]"));
  assert.equal((await dove(page)).y, 0, "422");
  stato.salva = "422-errori";
  await page.goto(base + "/modulo");
  await page.evaluate(() => document.getElementById("m").setAttribute("action", "/modulo"));
  await scorri(page, 500);
  await gesto(page, () => puntatore(page, "#m [value=salva]"));
  assert.ok(await page.evaluate(() => document.querySelector(".err.blocco").getBoundingClientRect().top >= 0), "l'elenco degli errori resta in vista");
  await contesto.close();

  const due = await apri("/lista?punto=1");
  await scorri(due.page, 640);
  await gesto(due.page, () => puntatore(due.page, "button:text('Va bene 2')"));
  assert.equal((await dove(due.page)).y, 0, "autofocus");
  await due.contesto.close();
});

test("posto: nel magazzino non vanno le parole di un'area di testo", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { utente: "", salva: "500" });
  await page.evaluate(() => {
    const t = document.querySelector("#m [name=testo]");
    t.defaultValue = "Diagnosi riservata";
    t.setAttribute("data-non-salvare", "");
  });
  await page.keyboard.press("Shift");
  await page.focus("#m [name=testo]");
  await gesto(page, () => page.evaluate(() => { setTimeout(() => document.getElementById("m").submit()); }));
  const posto = await page.evaluate(() => sessionStorage.getItem("pindot-posto"));
  assert.ok(posto.includes("textarea"), "il posto c'è");
  assert.ok(!posto.includes("Diagnosi"), posto);
  await contesto.close();
});

test("posto: un comando in un riquadro o in una sezione ora chiusi lascia il fuoco a ciò che li apre", async () => {
  for (const [apre, preme, atteso] of [["[popovertarget=r1]:not([popovertargetaction])", "#r1 form .btn", "Filtri"],
    ["summary", "details a", "Sezione"], ["summary", "[data-foglio=fs]", "Sezione"], ["[popovertarget=r1]:not([popovertargetaction])", "[data-foglio=fr1]", "Filtri"],
    ["body", "[data-foglio=fp]", "Prima"]]) { // la finestra col suo «Annulla» sta prima del comando
    const { page, contesto, errori } = await apri("/filtri", misure(900));
    await scorri(page, 500);
    await tastiera(page, apre);
    const finestra = (/data-foglio=(\w+)/.exec(preme) || [])[1];
    if (finestra) {
      await tastiera(page, preme);
      await gesto(page, () => tastiera(page, `#${finestra} button[name]`));
    } else await gesto(page, () => tastiera(page, preme));
    assert.equal((await dove(page)).a, atteso, preme);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

// ---------- modulo scritto ----------

async function scrivi(page) {
  await page.fill("#m [name=titolo]", "Assemblea di primavera");
  await page.fill("#m [name=testo]", "Due righe\nscritte a mano");
  await page.selectOption("#m [name=sede]", "b");
  await page.check("#m [name=soci]");
  await page.check("#m [value=s]");
  await page.fill("#m [name=chiave]", "segretissima");
  await page.fill("#m [name=mostrata]", "segretissima2");
  await page.fill("#m [name=escluso]", "da-non-tenere");
  await page.setInputFiles("#m [name=allegato]", { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await page.click("#m summary");
  await page.fill("#m [name=chiuso]", "nel chiuso");
}
const valori = (page) => page.evaluate(() => {
  const f = document.getElementById("m").elements;
  return { titolo: f.titolo.value, testo: f.testo.value, sede: f.sede.value, soci: f.soci.checked, turno: f.turno.value, chiave: f.chiave.value, mostrata: f.mostrata.value, escluso: f.escluso.value, chiuso: f.chiuso.value, file: f.allegato.value };
});
const SCRITTI = { titolo: "Assemblea di primavera", testo: "Due righe\nscritte a mano", sede: "b", soci: true, turno: "s", chiave: "", mostrata: "", escluso: "", chiuso: "nel chiuso", file: "" };
const VUOTI = { titolo: "", testo: "", sede: "a", soci: false, turno: "m", chiave: "", mostrata: "", escluso: "", chiuso: "", file: "" };
const salva = (page) => gesto(page, () => page.click("#m [value=salva]"));

test("modulo: dopo un 500 e Indietro torna il testo scritto, mai password, file o campi esclusi; non riparte da solo", async () => {
  const { page, contesto, errori } = await apri("/modulo", misure(1440), { salva: "500" });
  await scrivi(page);
  await salva(page);
  const tenuto = JSON.stringify(await copia(page));
  for (const segreto of ["segretissima", "da-non-tenere", "a.txt", "csrf"]) assert.ok(!tenuto.includes(segreto), segreto);
  await page.goBack();
  await dopo(300);
  assert.deepEqual(await valori(page), SCRITTI);
  assert.equal(await page.evaluate(() => document.querySelector("#m details").open), true);
  assert.equal(stato.ricevuti.length, 1);
  assert.equal(await copia(page), null);
  await page.reload();
  await dopo();
  assert.deepEqual(await valori(page), VUOTI);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("modulo: su un 422 il testo torna nella pagina d'errore stessa, con «input» sui campi rimessi e senza «change»", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "422" });
  await contesto.addInitScript(() => {
    window.eventi = [];
    for (const tipo of ["input", "change"]) document.addEventListener(tipo, (e) => window.eventi.push(`${tipo} ${e.target.name}`), true);
  });
  await page.reload();
  await scrivi(page);
  await salva(page);
  assert.deepEqual(await valori(page), SCRITTI);
  assert.deepEqual(await page.evaluate(() => window.eventi), ["titolo", "testo", "sede", "soci", "turno", "chiuso"].map((n) => `input ${n}`));
  await contesto.close();
});

test("modulo: ricaricando un 422 che torna vuoto il testo è ancora lì", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "422" });
  await scrivi(page);
  await salva(page);
  assert.deepEqual(await valori(page), SCRITTI);
  await page.reload();
  await dopo();
  assert.deepEqual(await valori(page), SCRITTI);
  await contesto.close();
});

test("modulo: ricaricando un 422 il testo torna anche se il pulsante l'ha mandato altrove; non dopo l'errore di un altro gesto allo stesso indirizzo", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "422" });
  await page.evaluate(() => document.querySelector("#m button:not([type=button])").setAttribute("formaction", "/salva?bozza"));
  await scrivi(page);
  await salva(page);
  assert.equal(new URL(page.url()).search, "?bozza");
  await page.reload();
  await dopo();
  assert.deepEqual(await valori(page), SCRITTI);
  await page.evaluate(() => { document.getElementById("solo-voto")?.remove(); document.body.insertAdjacentHTML("beforeend", '<form id="altro" method="post" action="/salva?bozza"><button class="btn">Vota</button></form>'); });
  await gesto(page, () => page.click("#altro button"));
  await page.reload();
  await dopo();
  assert.deepEqual(await valori(page), VUOTI);
  await contesto.close();
});

test("modulo: gli errori scritti dal server restano quando il testo torna", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "422-errori" });
  await page.fill("#m [name=titolo]", "Assemblea");
  await page.fill("#m [name=nota]", "n");
  await salva(page);
  await dopo(200);
  assert.deepEqual(await page.evaluate(() => [
    document.getElementById("t").value, document.querySelector("#m [name=nota]").value, document.getElementById("t-e").textContent,
    document.getElementById("t").getAttribute("aria-invalid"), document.querySelectorAll(".err.blocco li").length,
  ]), ["Assemblea", "n", "Errore: Titolo già usato.", "true", 1]);
  await contesto.close();
});

test("modulo: ciò che il server riscrive nel 422 resta scritto, anche se poi la sessione scade", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "422-riscrive", titolo: "Vecchio titolo" });
  await page.fill("#m [name=titolo]", "NUOVO titolo");
  await salva(page);
  await page.fill("#m [name=nota]", "nota corretta");
  stato.salva = "scaduta";
  await salva(page);
  await page.goto(base + "/modulo");
  assert.deepEqual(await page.evaluate(() => [document.getElementById("t").value, document.querySelector("#m [name=nota]").value]), ["NUOVO titolo", "nota corretta"]);
  await contesto.close();
});

test("modulo: un campo spento in partenza e acceso da chi scrive non fa perdere il testo", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "scaduta", spento: true });
  await page.fill("#m [name=testo]", "racconto lungo");
  await page.check("#m [name=altro]");
  await page.evaluate(() => { document.querySelector("#m [name=quale]").disabled = false; });
  await page.fill("#m [name=quale]", "il mio");
  await salva(page);
  await page.goto(base + "/modulo");
  assert.deepEqual(await page.evaluate(() => {
    const f = document.getElementById("m").elements;
    return [f.testo.value, f.altro.checked, f.quale.value, f.quale.disabled];
  }), ["racconto lungo", true, "il mio", true]);
  await contesto.close();
});

test("modulo: dopo un errore in testo semplice, una pagina arrivata con un reindirizzamento non butta la copia", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "500" });
  await scrivi(page);
  await salva(page);
  await dopo(2100); // chi riapre l'app non lo fa nell'istante dell'invio
  await page.goto(base + "/inizio");
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), SCRITTI);
  await contesto.close();
});

test("modulo: sessione scaduta, il testo aspetta all'accesso e torna al modulo, una volta sola", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "scaduta" });
  await scrivi(page);
  await salva(page);
  assert.equal(await page.evaluate(() => location.pathname), "/accesso");
  await page.goto(base + "/fatto");
  assert.ok(await copia(page), "aspetta");
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), SCRITTI);
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), VUOTI);
  await contesto.close();
});

test("modulo: il modulo di accesso non si copia e non copre il testo in attesa", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "scaduta" });
  await scrivi(page);
  await salva(page);
  await page.fill("[name=email]", "socio@esempio.example");
  await gesto(page, () => page.click("button:text('Entra')"));
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), SCRITTI);
  await contesto.close();
});

test("modulo: a un altro utente non torna, e la copia si butta", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "scaduta" });
  await scrivi(page);
  await salva(page);
  stato.utente = "8";
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), VUOTI);
  assert.equal(await copia(page), null);
  stato.utente = "7";
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), VUOTI);
  await contesto.close();
});

test("modulo: se la pagina non dice chi è l'utente non si copia niente", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "scaduta", utente: "" });
  await scrivi(page);
  await salva(page);
  assert.equal(await copia(page), null);
  await contesto.close();
});

test("modulo: a invio riuscito con una risposta lenta la copia e il gettone spariscono lo stesso", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { attributi: "data-gettone" });
  stato.lento = 2500;
  await page.fill("#m [name=titolo]", "Assemblea");
  await salva(page);
  assert.deepEqual(await page.evaluate(() => [location.pathname, sessionStorage.getItem("pindot-modulo"), sessionStorage.getItem("pindot-gettoni")]), ["/fatto", null, null]);
  await contesto.close();
});

test("modulo: dopo dieci minuti non torna più", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "scaduta" });
  await scrivi(page);
  await salva(page);
  await page.evaluate(() => {
    const m = JSON.parse(sessionStorage.getItem("pindot-modulo"));
    m.t -= 600001;
    sessionStorage.setItem("pindot-modulo", JSON.stringify(m));
  });
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), VUOTI);
  assert.equal(await copia(page), null);
  await contesto.close();
});

test("modulo: invio senza rete, Indietro, il testo c'è", async () => {
  const { page, contesto } = await apri("/modulo");
  await scrivi(page);
  await contesto.setOffline(true);
  await page.click("#m [value=salva]");
  await dopo(500);
  await contesto.setOffline(false);
  await page.goBack();
  await dopo(300);
  assert.deepEqual(await valori(page), SCRITTI);
  assert.equal(stato.ricevuti.length, 0);
  await contesto.close();
});

test("modulo: non vale come riuscita una pagina con data-non-inviato (senza rete) né un reindirizzamento a un errore", async () => {
  for (const come of ["senza-rete", "guasto"]) {
    const { page, contesto } = await apri("/modulo", misure(1440), { salva: come });
    await scrivi(page);
    await salva(page);
    await page.goto(base + "/modulo");
    assert.deepEqual(await valori(page), SCRITTI, come);
    await contesto.close();
  }
});

test("modulo: in una finestra, che si riapre", async () => {
  const { page, contesto } = await apri("/modulo", misure(390), { salva: "scaduta" });
  await page.click("[data-foglio=f]");
  await page.fill("#f [name=nome]", "Coro della sede");
  await gesto(page, () => page.click("#f button:text('Crea')"));
  await page.goto(base + "/modulo");
  await dopo();
  assert.deepEqual(await page.evaluate(() => [document.getElementById("f").matches(":modal"), document.querySelector("#f [name=nome]").value, document.querySelector("#m [name=titolo]").value]), [true, "Coro della sede", ""]);
  await contesto.close();
});

test("modulo: un voto o un pulsante solo non coprono il testo in attesa", async () => {
  const due = await apri("/modulo", misure(1440), { salva: "500" });
  await scrivi(due.page);
  await salva(due.page);
  await due.page.goto(base + "/banco");
  await gesto(due.page, () => due.page.click("#conferma button").then(() => clic(due.page, "#conferma button")));
  await due.page.goto(base + "/modulo");
  assert.deepEqual(await valori(due.page), SCRITTI);
  await due.contesto.close();
});

test("modulo: di un modulo già pieno torna solo ciò che era stato scritto; la versione di allora con data-rimetti", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "scaduta" });
  await page.fill("#m [name=nota]", "mia nota");
  await salva(page);
  stato.titolo = "cambiato da un altro";
  await page.goto(base + "/modulo");
  assert.deepEqual(await page.evaluate(() => {
    const f = document.getElementById("m").elements;
    return [f.titolo.value, f.nota.value, f.versione.value];
  }), ["cambiato da un altro", "mia nota", "1"]);
  await contesto.close();
});

// ---------- conflitto: un altro ha salvato intanto. La versione nuova sta nel campo data-rimetti="no" ----------

const inScheda = (page) => page.evaluate(() => ["versione", "scelta", "titolo", "nota"].map((n) => document.getElementById("m").elements[n].value));
// titolo scritto e una scelta che sta in un campo nascosto
async function compila(page) {
  await page.fill("#m [name=titolo]", "mio");
  await page.evaluate(() => { document.getElementById("m").elements.scelta.value = "1"; });
}
// un altro salva: svuota la nota e, se vuole, cambia il titolo
const altro = (cambi = { nota: "" }) => Object.assign(stato.dati, cambi, { v: stato.dati.v + 1 });
const salvato = () => [stato.dati.titolo, stato.dati.nota, stato.dati.scelta];

for (const [come, codice] of [["409", 409], ["Safari, che non dice lo stato", 200]]) {
  test(`conflitto (${come}): la versione nuova resta, testo e scelta tornano, il campo svuotato da un altro resta vuoto`, async () => {
    const { page, contesto, errori } = await apri("/scheda", misure(1440), { codice });
    await compila(page);
    altro();
    await salva(page);
    assert.deepEqual(await inScheda(page), ["2", "1", "mio", ""]);
    await page.reload();
    await dopo();
    assert.deepEqual(await inScheda(page), ["2", "1", "mio", ""], "ricaricata");
    altro({});
    await salva(page);
    assert.deepEqual(await inScheda(page), ["3", "1", "mio", ""], "secondo conflitto");
    await salva(page);
    assert.deepEqual([salvato(), stato.conflitti], [["mio", "", "1"], 3]); // il primo, la ricarica che rimanda, il secondo
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

test("conflitto di un altro modulo con una copia in sospeso: la versione di allora, niente si copre senza avviso", async () => {
  const { page, contesto } = await apri("/scheda");
  await compila(page);
  stato.errore = "500";
  await salva(page);
  altro({ titolo: "loro" });
  await page.goto(base + "/solo-voto");
  await gesto(page, () => page.click("#v button"));
  assert.equal((await inScheda(page))[0], "1");
  await salva(page);
  assert.deepEqual([stato.dati.titolo, stato.conflitti], ["loro", 1]);
  await contesto.close();
});

for (const [come, errore] of [["dal conflitto", ""], ["da un 500", "500"]]) {
  test(`conflitto, Indietro ${come}: il valore di allora rimesso in un campo vuoto non passa per scritto`, async () => {
    const { page, contesto } = await apri("/scheda");
    await compila(page);
    stato.errore = errore;
    if (errore) await salva(page);
    altro();
    if (!errore) await salva(page);
    await indietro(page);
    assert.deepEqual(await inScheda(page), ["1", "1", "mio", "vecchia"]);
    await salva(page);
    assert.deepEqual(await inScheda(page), ["2", "1", "mio", ""]);
    await salva(page);
    assert.deepEqual([salvato(), stato.conflitti], [["mio", "", "1"], errore ? 1 : 2]);
    await contesto.close();
  });
}

test("un valore rimesso e poi riportato da un reset a quello della pagina non è scritto: non copre il salvataggio di un altro", async () => {
  const { page, contesto } = await apri("/scheda");
  await compila(page);
  stato.errore = "500";
  await salva(page);
  altro();
  await indietro(page);
  assert.equal(await page.inputValue("#m [name=nota]"), "vecchia");
  await page.evaluate(() => document.getElementById("m").reset());
  await page.fill("#m [name=titolo]", "mio");
  stato.errore = "500";
  await salva(page);
  altro({ nota: "loro" });
  await page.goto(base + "/scheda");
  assert.deepEqual(await inScheda(page).then((x) => x.slice(2)), ["mio", "loro"]);
  await contesto.close();
});

test("conflitto senza «no» nella pagina: resta il 409 a ogni invio, mai una sovrascrittura", async () => {
  const { page, contesto } = await apri("/scheda", misure(1440), { segno: "data-rimetti" });
  await compila(page);
  altro();
  for (const giro of [1, 2, 3]) {
    await salva(page);
    assert.deepEqual([(await inScheda(page))[0], stato.conflitti], ["1", giro]);
  }
  assert.deepEqual(salvato(), ["T", "", "0"]);
  await contesto.close();
});

test("un errore che non è un conflitto (422): data-rimetti rimette ancora la versione di allora", async () => {
  const { page, contesto } = await apri("/scheda");
  await compila(page);
  stato.errore = "422";
  altro();
  await salva(page);
  assert.deepEqual((await inScheda(page)).slice(0, 3), ["1", "1", "mio"]);
  await salva(page);
  assert.deepEqual([salvato(), stato.conflitti], [["T", "", "0"], 1]);
  await contesto.close();
});

test("conflitto: un nascosto data-rimetti mai toccato e cambiato da un altro resta quello della pagina, e salvando non si copre", async () => {
  const { page, contesto } = await apri("/scheda");
  await page.fill("#m [name=titolo]", "mio");
  altro({ scelta: "2" });
  await salva(page);
  assert.deepEqual(await inScheda(page), ["2", "2", "mio", "vecchia"]);
  await salva(page);
  assert.deepEqual([salvato(), stato.conflitti], [["mio", "vecchia", "2"], 1]);
  await contesto.close();
});

test("conflitto: un testo rimesso e poi scartato con un reset non è più scritto, torna il valore dell'altro", async () => {
  const { page, contesto } = await apri("/scheda");
  await page.fill("#m [name=titolo]", "mio");
  stato.errore = "500";
  await salva(page);
  await indietro(page);
  assert.equal(await page.inputValue("#m [name=titolo]"), "mio");
  await page.evaluate(() => document.getElementById("m").reset());
  altro({ titolo: "loro" });
  await salva(page);
  assert.equal(await page.inputValue("#m [name=titolo]"), "loro");
  await salva(page);
  assert.deepEqual([stato.dati.titolo, stato.conflitti], ["loro", 1]);
  await contesto.close();
});

// Indietro con la pagina presa dalla cache del browser (senza no-store): le GET contate dal server e il tipo di
// navigazione dicono che non è stata richiesta di nuovo, e che non viene dalla bfcache
const dallaCache = async (page) => assert.deepEqual(
  [stato.lette.filter((u) => u === "/scheda").length, await page.evaluate(() => performance.getEntriesByType("navigation")[0].type)], [1, "back_forward"]);

// senza autocomplete="off" il browser rimette da sé tendine e caselle dopo gli script: la versione non deve essere quella nuova
for (const completa of [false, true]) {
  test(`conflitto, poi un 500, Indietro fino alla pagina in cache${completa ? ", il browser rimette i suoi campi" : ""}: un altro 409, niente si copre in silenzio`, async () => {
    const { page, contesto } = await apri("/scheda", misure(1440), { cache: true, completa, dati: { v: 1, titolo: "T", nota: "vecchia", scelta: "0", sede: "a" } });
    await compila(page);
    altro({ nota: "", sede: "b" });
    await salva(page);
    stato.errore = "500";
    await salva(page);
    await indietro(page);
    await indietro(page);
    await dallaCache(page);
    assert.deepEqual(await inScheda(page), ["1", "1", "mio", "vecchia"]);
    await salva(page);
    assert.deepEqual([await inScheda(page), await page.inputValue("#m [name=sede]"), stato.conflitti], [["2", "1", "mio", ""], "b", 2]);
    await salva(page);
    assert.deepEqual([salvato(), stato.dati.sede, stato.conflitti], [["mio", "", "1"], "b", 2]);
    await contesto.close();
  });
}

test("un reset su un 422 che riscrive il testo lo lascia lì: al conflitto dopo torna ancora", async () => {
  const { page, contesto } = await apri("/scheda");
  await page.fill("#m [name=titolo]", "mio");
  stato.errore = "eco";
  await salva(page);
  await page.evaluate(() => document.getElementById("m").reset());
  await page.fill("#m [name=nota]", "nota mia");
  altro({ scelta: "2" });
  await salva(page);
  assert.deepEqual(await inScheda(page), ["2", "2", "mio", "nota mia"]);
  await contesto.close();
});

test("conflitto: un datetime-local coi secondi, non toccato e cambiato da un altro, non passa per scritto", async () => {
  const { page, contesto } = await apri("/scheda", misure(1440), { dati: { v: 1, titolo: "T", nota: "vecchia", scelta: "0", quando: "2026-01-01T10:00:00" } });
  await page.fill("#m [name=titolo]", "mio");
  altro({ quando: "2026-02-02T11:00:00" });
  await salva(page);
  assert.equal(await page.inputValue("#m [name=quando]"), "2026-02-02T11:00");
  await salva(page);
  assert.deepEqual([stato.dati.titolo, stato.dati.quando, stato.conflitti], ["mio", "2026-02-02T11:00", 1]);
  await contesto.close();
});

test("modulo: il modulo di un'altra riga (campo nascosto diverso) non riceve il testo; data-cambia non conta", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "scaduta" });
  await scrivi(page);
  await salva(page);
  stato.riga = "2";
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), VUOTI);
  stato.riga = "1";
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), SCRITTI);
  await contesto.close();
});

test("modulo: chi lo manda con fetch (preventDefault) o un modulo con data-non-salvare non lascia copie", async () => {
  const { page, contesto } = await apri("/modulo");
  await page.evaluate(() => document.getElementById("m").addEventListener("submit", (e) => e.preventDefault()));
  await scrivi(page);
  await page.click("#m [value=salva]");
  await dopo();
  assert.equal(await copia(page), null);
  // annullato anche dopo, da un ascoltatore su window nato dopo il nostro
  await page.reload();
  await page.evaluate(() => addEventListener("submit", (e) => e.preventDefault()));
  await scrivi(page);
  await page.click("#m [value=salva]");
  await dopo();
  assert.equal(await copia(page), null);
  await page.reload();
  await page.evaluate(() => document.getElementById("m").setAttribute("data-non-salvare", ""));
  stato.salva = "scaduta";
  await scrivi(page);
  await salva(page);
  assert.equal(await copia(page), null);
  await contesto.close();
});

test("modulo: tornata la pagina dalla cache dopo un invio non riuscito, un voto dopo non butta la copia", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "500" });
  await scrivi(page);
  await salva(page);
  await page.goto(base + "/banco");
  // come se il 500 non fosse passato da nessuna pagina con lo script: copia ancora «appena inviata»
  await page.evaluate(() => {
    const m = JSON.parse(sessionStorage.getItem("pindot-modulo"));
    delete m.x;
    sessionStorage.setItem("pindot-modulo", JSON.stringify(m));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await page.click("#conferma button");
  stato.salva = "ok";
  await gesto(page, () => clic(page, "#conferma button"));
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), SCRITTI);
  await contesto.close();
});

test("modulo: la finestra in una linguetta o in una sezione chiusa si riapre dove si vede; altrove chiusa non blocca la pagina", async () => {
  for (const [id, prima] of [["fl", ".viste a[href='#a2']"], ["fs", "summary"], ["fr", "[popovertarget=r]"]]) {
    const { page, contesto, errori } = await apri("/finestre", misure(390), { salva: "422-finestre" });
    await page.click(prima);
    await page.click(`[data-foglio=${id}]`);
    await page.fill(`#${id} input`, "Mario");
    await gesto(page, () => page.click(`#${id} button`));
    await dopo(300);
    assert.deepEqual(await page.evaluate((id) => {
      const d = document.getElementById(id), a = document.querySelector(".viste a");
      const r = a.getBoundingClientRect(), sotto = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return [d.matches(":modal"), d.getClientRects().length > 0, d.querySelector("input").value, sotto === document.documentElement && !d.getClientRects().length];
    }, id), id === "fr" ? [false, false, "Mario", false] : [true, true, "Mario", false], id);
    // la linguetta aperta da qui si annota nella cronologia, se no Indietro ne aprirebbe un'altra
    if (id === "fl") assert.deepEqual(await page.evaluate(() => history.state.pindotViste), ["a2"]);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("modulo: caselle, radio e scelta multipla si ritrovano dal valore, anche se l'elenco cambia ordine o voci", async () => {
  for (const [ordine, atteso] of [[[2, 1, 3], [["1"], "d1", ["1"]]], [[4, 2, 3], [[], "", []]]]) {
    const { page, contesto } = await apri("/scelte", misure(1440), { salva: "500" });
    await page.check("[name=socio][value='1']");
    await page.check("[name=data][value=d1]");
    await page.selectOption("[name=m]", "1");
    await page.check("[name=presente] >> nth=1");
    await gesto(page, () => page.click("#s button"));
    stato.ordine = ordine;
    await page.goto(base + "/scelte");
    assert.deepEqual(await page.evaluate(() => {
      const f = document.getElementById("s"), accesi = (n) => Array.from(f.querySelectorAll(`[name=${n}]`), (c) => c.checked);
      return [Array.from(f.querySelectorAll("[name=socio]:checked"), (c) => c.value), f.elements.data.value,
        Array.from(f.elements.m.selectedOptions, (o) => o.value), accesi("presente")];
    }), [...atteso, [false, true]], String(ordine));
    await contesto.close();
  }
});

test("modulo: interrotto, rimessi i valori di partenza e salvato: la scelta scartata non torna", async () => {
  const { page, contesto } = await apri("/modulo");
  stato.lento = 1500;
  await page.selectOption("#m [name=sede]", "b");
  await page.check("#m [name=soci]");
  await page.evaluate(() => { setTimeout(() => document.querySelector("#m [value=salva]").click()); });
  await dopo(300);
  await (await contesto.newCDPSession(page)).send("Page.stopLoading");
  await dopo(100);
  stato.lento = 0;
  await page.selectOption("#m [name=sede]", "a");
  await page.uncheck("#m [name=soci]");
  await salva(page);
  await page.goto(base + "/modulo");
  assert.deepEqual(await valori(page), VUOTI);
  assert.equal(await copia(page), null);
  await contesto.close();
});

// ---------- modulo scritto: la copia già consegnata alla pagina d'errore ----------

// il foglio inviato sbagliato: il 422 ridà lo stesso modulo già pieno, con la finestra riaperta
async function sbagliato(larghezza = 390) {
  const a = await apri("/modulo", misure(larghezza), { salva: "422-riscrive" });
  await a.page.click("[data-foglio=f]");
  await a.page.fill("#f [name=nome]", "Coro della sede");
  await gesto(a.page, () => a.page.click("#f button:text('Crea')"));
  return a;
}
// -2 scavalca il 422 di mezzo, che il browser non sa ridare senza rimandare l'invio
const indietro = (page, passi = 1) => gesto(page, () => page.evaluate((n) => { setTimeout(() => history.go(-n)); }, passi));
const foglio = (page) => page.evaluate(() => [document.getElementById("f").matches(":modal"), document.querySelector("#f [name=nome]").value]);

test("modulo: 422 con lo stesso modulo già pieno, poi Indietro: finestra riaperta col testo, una volta sola", async () => {
  for (const larghezza of [390, 1440]) {
    const { page, contesto, errori } = await sbagliato(larghezza);
    assert.deepEqual(await foglio(page), [true, "Coro della sede"], "sulla pagina d'errore");
    await indietro(page);
    assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0].type), "back_forward");
    assert.deepEqual(await foglio(page), [true, "Coro della sede"]);
    assert.equal(await copia(page), null);
    await gesto(page, () => page.reload());
    assert.deepEqual(await foglio(page), [false, ""]);
    assert.equal(stato.ricevuti.length, 1);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("modulo: dopo il 422, una pagina raggiunta senza Indietro butta la copia consegnata; una d'errore no", async () => {
  const { page, contesto } = await sbagliato();
  await page.goto(base + "/guasto");
  assert.ok(await copia(page), "una pagina d'errore non la butta");
  await page.goto(base + "/modulo");
  assert.deepEqual(await foglio(page), [false, ""]);
  assert.equal(await copia(page), null);
  await contesto.close();
});

test("modulo: dopo il 422 ed Esc, un'altra pagina d'errore con lo stesso modulo non riapre la finestra; Indietro sì", async () => {
  const { page, contesto } = await sbagliato();
  await page.keyboard.press("Escape");
  stato.salva = "409";
  await gesto(page, () => page.click("#solo-voto button"));
  assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation")[0].responseStatus), 409);
  assert.deepEqual(await foglio(page), [false, ""], "sulla seconda pagina d'errore");
  assert.ok(await copia(page), "la copia si tiene");
  await indietro(page, 2);
  assert.deepEqual(await foglio(page), [true, "Coro della sede"]);
  await contesto.close();
});

test("modulo: sul 422 Esc chiude e il testo torna con Indietro; «Annulla» lo scarta", async () => {
  for (const [come, atteso] of [["esc", [true, "Coro della sede"]], ["annulla", [false, ""]]]) {
    const { page, contesto } = await sbagliato();
    if (come === "esc") await page.keyboard.press("Escape");
    else await page.click("#f [data-chiudi]");
    assert.equal((await foglio(page))[0], false, come);
    await indietro(page);
    assert.deepEqual(await foglio(page), atteso, come);
    await contesto.close();
  }
});

test("modulo: sul 422 un reset del modulo scarta la copia; uno annullato dall'app o di un altro modulo no", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { salva: "422-riscrive" });
  await page.fill("#m [name=titolo]", "Assemblea");
  await salva(page);
  await page.evaluate(() => {
    const ferma = (e) => e.preventDefault();
    document.addEventListener("reset", ferma);
    document.getElementById("m").reset();
    document.removeEventListener("reset", ferma);
    document.getElementById("solo-voto").reset();
  });
  assert.ok(await copia(page));
  // un campo nascosto riscritto dall'app (un componente, un conto) non salva ciò che si scarta
  await page.evaluate(() => { const f = document.getElementById("m"); f.elements.riga.value = "9"; f.reset(); });
  assert.equal(await copia(page), null);
  await indietro(page);
  assert.equal(await page.inputValue("#t"), "");
  await contesto.close();
});

test("modulo: dopo il 422 l'invio corretto riesce, la copia si butta e tornando indietro non ricompare", async () => {
  const { page, contesto } = await sbagliato();
  stato.salva = "ok";
  await page.fill("#f [name=nome]", "Coro della parrocchia");
  await gesto(page, () => page.click("#f button:text('Crea')"));
  assert.equal(await page.evaluate(() => location.pathname), "/fatto");
  assert.equal(await copia(page), null);
  await indietro(page, 2);
  assert.deepEqual(await foglio(page), [false, ""]);
  await contesto.close();
});

test("modulo: un secondo 422 sostituisce la copia", async () => {
  const { page, contesto } = await sbagliato();
  await page.fill("#f [name=nome]", "Coro della parrocchia");
  await gesto(page, () => page.click("#f button:text('Crea')"));
  assert.equal(stato.ricevuti.length, 2);
  await indietro(page, 2);
  assert.deepEqual(await foglio(page), [true, "Coro della parrocchia"]);
  assert.equal(await copia(page), null);
  await contesto.close();
});

test("modulo: anche la copia consegnata vale dieci minuti e solo per lo stesso utente", async () => {
  for (const come of ["tempo", "utente"]) {
    const { page, contesto } = await sbagliato();
    if (come === "utente") stato.utente = "8";
    else await page.evaluate(() => {
      const m = JSON.parse(sessionStorage.getItem("pindot-modulo"));
      m.t -= 600001;
      sessionStorage.setItem("pindot-modulo", JSON.stringify(m));
    });
    await indietro(page);
    assert.deepEqual(await foglio(page), [false, ""], come);
    assert.equal(await copia(page), null, come);
    await contesto.close();
  }
});

test("modulo: pagina ripresa intera dalla cache del browser, niente doppioni e la copia com'era", async () => {
  const { page, contesto, errori } = await sbagliato();
  const prima = await copia(page);
  await page.fill("#f [name=nome]", "corretto dopo");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  assert.deepEqual(await foglio(page), [true, "corretto dopo"]);
  assert.deepEqual(await copia(page), prima);
  assert.deepEqual(errori, []);
  await contesto.close();
});

// ---------- doppio invio ----------

const occupato = (page, selettore) => page.evaluate((s) => [document.querySelector(s).getAttribute("aria-busy"), document.querySelector(s).disabled], selettore);
const clic = (page, selettore) => page.evaluate((s) => document.querySelector(s).click(), selettore);
const invio = async (page) => { await page.keyboard.press("Enter"); await dopo(100); };

test("doppio invio: il secondo non parte, il pulsante è in attesa e non spento, il suo name=value arriva", async () => {
  const { page, contesto, errori } = await apri("/banco");
  await page.fill("#f [name=nome]", "Anna");
  stato.trattieni = true;
  await page.evaluate(() => {
    window.sentiti = 0;
    document.getElementById("f").addEventListener("submit", () => { window.sentiti++; });
  });
  await page.focus("#f [name=nome]");
  await clic(page, "#f [value=salva]");
  assert.deepEqual(await occupato(page, "#f [value=salva]"), ["true", false]);
  await clic(page, "#f [value=salva]");
  await page.evaluate(() => document.getElementById("f").requestSubmit());
  await clic(page, "#f [value=altro]");
  await invio(page);
  await dopo(300);
  assert.equal(stato.ricevuti.length, 1);
  assert.equal(stato.ricevuti[0].campi.get("come"), "salva");
  assert.equal(await page.evaluate(() => window.sentiti), 1, "l'app non sente il secondo");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("doppio invio: requestSubmit senza pulsante", async () => {
  const due = await apri("/banco");
  stato.trattieni = true;
  await due.page.evaluate(() => { const f = document.getElementById("f"); f.elements.nome.value = "A"; f.requestSubmit(); f.requestSubmit(); });
  await dopo(300);
  assert.equal(stato.ricevuti.length, 1);
  assert.deepEqual(await occupato(due.page, "#f [value=salva]"), ["true", false]);
  await due.contesto.close();
});

test("doppio invio: un campo non valido non lascia il pulsante in attesa", async () => {
  const { page, contesto } = await apri("/banco");
  await page.click("#f [value=salva]");
  assert.deepEqual(await occupato(page, "#f [value=salva]"), [null, false]);
  await page.fill("#f [name=nome]", "Anna");
  await gesto(page, () => page.click("#f [value=salva]"));
  assert.equal(stato.ricevuti.length, 1);
  await contesto.close();
});

test("doppio invio: conferma a due tocchi, il primo non segna niente, il secondo parte una volta", async () => {
  const { page, contesto } = await apri("/banco");
  stato.trattieni = true;
  await page.click("#conferma button");
  assert.deepEqual(await occupato(page, "#conferma button"), [null, false]);
  await clic(page, "#conferma button");
  await clic(page, "#conferma button");
  await clic(page, "#conferma button");
  await dopo(300);
  assert.equal(stato.ricevuti.length, 1);
  assert.deepEqual(await occupato(page, "#conferma button"), ["true", false]);
  await contesto.close();
});

test("doppio invio: scheda nuova, scaricamento e modulo GET o dialog non si bloccano", async () => {
  const { page, contesto } = await apri("/banco");
  for (const id of ["nuova", "scarica", "scarica-b"]) {
    stato.ricevuti = [];
    await page.click(`#${id} button`);
    await dopo(250);
    await page.click(`#${id} button`);
    await dopo(250);
    assert.equal(stato.ricevuti.length, 2, id);
    assert.deepEqual(await occupato(page, `#${id} button`), [null, false], id);
  }
  await page.evaluate(() => document.getElementById("d").showModal());
  await page.click("#d button:text('Chiudi')");
  assert.equal(await page.evaluate(() => document.getElementById("d").open), false);
  await contesto.close();
});

test("doppio invio: si libera se uno script annulla, tornando dalla cache e chiudendo la finestra", async () => {
  const { page, contesto } = await apri("/banco");
  await page.evaluate(() => {
    window.annulla = true;
    addEventListener("submit", (e) => { if (window.annulla) e.preventDefault(); });
  });
  await page.fill("#f [name=nome]", "Anna");
  await page.click("#f [value=salva]");
  await dopo();
  assert.deepEqual(await occupato(page, "#f [value=salva]"), [null, false], "annullato dopo");
  stato.trattieni = true;
  await page.evaluate(() => { window.annulla = false; });
  await clic(page, "#f [value=salva]");
  await dopo();
  assert.deepEqual(await occupato(page, "#f [value=salva]"), ["true", false]);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  assert.deepEqual(await occupato(page, "#f [value=salva]"), [null, false], "dalla cache");
  await contesto.close();

  const due = await apri("/banco");
  stato.trattieni = true;
  await due.page.evaluate(() => document.getElementById("d").showModal());
  await clic(due.page, "#dentro button");
  await dopo(300);
  assert.deepEqual(await occupato(due.page, "#dentro button"), ["true", false]);
  await due.page.evaluate(() => document.getElementById("d").close());
  await dopo();
  assert.deepEqual(await occupato(due.page, "#dentro button"), [null, false], "finestra chiusa");
  await due.contesto.close();
});

// un invio lento: tutto ciò che si fa nella pagina va fatto prima della risposta
const lento = async (prima) => {
  const uno = await apri("/banco", misure(1440), prima);
  stato.lento = 1500;
  await uno.page.fill("#f [name=nome]", "Anna");
  return uno;
};

test("doppio invio: se si interrompe il caricamento il pulsante si libera e si riprova", async () => {
  const { page, contesto } = await lento({ attributi: "data-gettone" });
  await page.evaluate(() => { setTimeout(() => document.querySelector("#f [value=salva]").click()); });
  await dopo(300);
  await (await contesto.newCDPSession(page)).send("Page.stopLoading");
  await dopo(100);
  assert.deepEqual(await occupato(page, "#f [value=salva]"), [null, false]);
  stato.lento = 0;
  await gesto(page, () => page.click("#f [value=salva]"));
  assert.equal(stato.ricevuti.length, 2);
  assert.equal(gettoni()[1], gettoni()[0], "il primo è senza risposta: stesso gettone, il server non scrive due volte");
  await contesto.close();
});

test("doppio invio: una linguetta, un #ancora o un altro modulo mentre si aspetta non liberano il pulsante", async () => {
  const { page, contesto } = await lento();
  assert.deepEqual(await page.evaluate(async () => {
    const aspetta = () => new Promise((ok) => setTimeout(ok, 200));
    const busy = (s) => document.querySelector(s).getAttribute("aria-busy");
    const esiti = [];
    document.getElementById("f").requestSubmit();
    await aspetta();
    history.replaceState(null, "", "#uno");
    location.hash = "due";
    await aspetta();
    esiti.push(busy("#f [value=salva]"));
    document.getElementById("segreta").requestSubmit();
    await aspetta();
    esiti.push(busy("#segreta button"));
    return esiti;
  }), ["true", "true"]);
  await contesto.close();
});

// un collegamento premuto subito dopo l'invio lo sostituisce: la pagina che arriva non è la sua risposta, anche se è passata da un reindirizzamento
test("modulo: un collegamento premuto mentre si aspetta non butta né il testo né il gettone", async () => {
  for (const meta of ["/fatto", "/inizio"]) {
    const { page, contesto } = await lento({ attributi: "data-gettone" });
    await page.evaluate((meta) => {
      document.querySelector("#f [value=salva]").click();
      const a = document.body.appendChild(Object.assign(document.createElement("a"), { href: meta, textContent: "Via" }));
      setTimeout(() => a.click(), 300);
    }, meta);
    await page.waitForURL("**/fatto");
    await dopo(1500);
    stato.lento = 0;
    await page.goto(base + "/banco");
    assert.equal(await page.inputValue("#f [name=nome]"), "Anna", meta);
    await gesto(page, () => page.click("#f [value=salva]"));
    const [primo, secondo] = gettoni();
    assert.equal(secondo, primo, `${meta}: il server non scrive due volte`);
    await contesto.close();
  }
});

// Chrome annulla l'invio in corso anche per un collegamento che poi la pagina non la cambia
test("doppio invio: un allegato o un numero di telefono premuto mentre si aspetta libera il pulsante", async () => {
  for (const meta of ["/scarica", "tel:123"]) {
    const { page, contesto } = await lento({ attributi: "data-gettone" });
    await page.evaluate((meta) => {
      document.querySelector("#f [value=salva]").click();
      const a = document.body.appendChild(Object.assign(document.createElement("a"), { href: meta, textContent: "Via" }));
      setTimeout(() => a.click(), 300);
    }, meta);
    await dopo(2000);
    assert.deepEqual(await occupato(page, "#f [value=salva]"), [null, false], meta);
    stato.lento = 0;
    await gesto(page, () => page.click("#f [value=salva]"));
    assert.equal(stato.ricevuti.length, 2, meta);
    assert.equal(gettoni()[1], gettoni()[0], meta);
    await contesto.close();
  }
});

// Safari non dice niente di un collegamento a un telefono: senza «navigation» si imita
test("doppio invio: anche se il browser non dice niente, un numero di telefono libera il pulsante e il gettone resta", async () => {
  const { page, contesto } = await lento({ attributi: "data-gettone" });
  await page.addInitScript(() => Object.defineProperty(window, "navigation", { value: undefined }));
  await page.reload();
  await page.fill("#f [name=nome]", "Anna");
  await page.evaluate(() => {
    document.querySelector("#f [value=salva]").click();
    const a = document.body.appendChild(Object.assign(document.createElement("a"), { href: "tel:123", textContent: "Via" }));
    setTimeout(() => a.click(), 300);
  });
  await dopo(600);
  assert.deepEqual(await occupato(page, "#f [value=salva]"), [null, false]);
  stato.lento = 0;
  await gesto(page, () => page.click("#f [value=salva]"));
  assert.equal(stato.ricevuti.length, 2);
  assert.equal(gettoni()[1], gettoni()[0], "il server non scrive due volte");
  await contesto.close();
});

test("modulo: chiusa la finestra mentre si aspetta, un collegamento non butta il gettone; se arriva la risposta non resta niente", async () => {
  for (const meta of ["/fatto", "/inizio", ""]) {
    const { page, contesto } = await apri("/modulo", misure(1440), { attributi: "data-gettone" });
    stato.lento = 1500;
    await page.click("[data-foglio=f]");
    await page.fill("#f [name=nome]", "Anna");
    await page.evaluate((meta) => {
      document.querySelector("#f .btn:not([data-chiudi])").click();
      setTimeout(() => document.getElementById("f").close(), 300);
      const a = document.getElementById("via");
      a.href = meta;
      if (meta) setTimeout(() => a.click(), 600);
    }, meta);
    await page.waitForURL("**/fatto");
    await dopo(1500);
    if (!meta) {
      assert.deepEqual(await page.evaluate(() => [sessionStorage.getItem("pindot-modulo"), sessionStorage.getItem("pindot-gettoni")]), [null, null], "risposta arrivata");
    } else {
      stato.lento = 0;
      await page.goto(base + "/modulo");
      await dopo();
      assert.equal(await page.inputValue("#f [name=nome]"), "Anna", meta);
      await gesto(page, () => page.click("#f button:text('Crea')"));
      assert.equal(gettoni()[1], gettoni()[0], `${meta}: il server non scrive due volte`);
    }
    await contesto.close();
  }
});

test("modulo: senza rete, poi la pagina d'errore ricaricata che arriva a buon fine: il testo non torna", async () => {
  const { page, contesto } = await apri("/modulo", misure(1440), { attributi: "data-gettone" });
  await page.fill("#m [name=titolo]", "Anna");
  await contesto.setOffline(true);
  await page.click("#m [value=salva]");
  await dopo(2500);
  await contesto.setOffline(false);
  await gesto(page, () => page.reload());
  assert.deepEqual(await page.evaluate(() => [location.pathname, sessionStorage.getItem("pindot-modulo"), sessionStorage.getItem("pindot-gettoni")]), ["/fatto", null, null]);
  assert.equal(stato.ricevuti.length, 1);
  await contesto.close();
});

test("gettone: dopo un invio senza risposta, ricaricare una pagina che porta altrove non lo butta", async () => {
  const { page, contesto } = await apri("/banco", misure(1440), { attributi: "data-gettone" });
  await perso(page, contesto, "Anna");
  const primo = await sospeso(page);
  stato.sposta = true;
  await gesto(page, () => page.reload());
  assert.equal(await page.evaluate(() => location.pathname), "/fatto");
  assert.equal(await sospeso(page), primo);
  await contesto.close();
});

// ---------- gettone ----------

const gettoni = () => stato.ricevuti.map((r) => r.campi.get("gettone"));
const invii = async (page, nome) => {
  await page.fill("#f [name=nome]", nome);
  await gesto(page, () => page.click("#f [value=salva]"));
};
// un invio di cui la risposta non arriva: senza rete, poi Indietro
async function perso(page, contesto, nome) {
  await page.fill("#f [name=nome]", nome);
  await contesto.setOffline(true);
  await page.click("#f [value=salva]");
  await dopo(400);
  await contesto.setOffline(false);
  await page.goBack();
  await dopo(300);
}
const sospeso = (page) => page.evaluate(() => Object.values(JSON.parse(sessionStorage.getItem("pindot-gettoni")))[0][0]);

test("gettone: senza data-gettone nessun campo in più", async () => {
  const { page, contesto } = await apri("/banco");
  await invii(page, "Anna");
  assert.deepEqual(gettoni(), [null]);
  await contesto.close();
});

test("gettone: nuovo a ogni invio di cui è arrivata la risposta; lo stesso se non è arrivata e il contenuto è quello", async () => {
  const { page, contesto } = await apri("/banco", misure(1440), { attributi: "data-gettone" });
  await invii(page, "Anna");
  await page.goto(base + "/banco");
  await invii(page, "Anna");
  const [a, b] = gettoni();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, b);

  await page.goto(base + "/banco");
  const sicurezza = (valore) => page.evaluate((v) => {
    const c = document.querySelector("#f [name=sicurezza]") || document.getElementById("f").appendChild(Object.assign(document.createElement("input"), { type: "hidden", name: "sicurezza" }));
    c.setAttribute("data-cambia", "");
    c.value = v;
  }, valore);
  await sicurezza("uno");
  await perso(page, contesto, "Anna");
  const primo = await sospeso(page);
  assert.ok(!(await page.evaluate(() => sessionStorage.getItem("pindot-gettoni"))).includes("Anna"), "nel magazzino non va il testo");
  stato.ricevuti = [];
  await sicurezza("due");
  await invii(page, "Anna");
  assert.deepEqual(gettoni(), [primo]);
  await page.goto(base + "/banco");
  await perso(page, contesto, "Bruno");
  const secondo = await sospeso(page);
  stato.ricevuti = [];
  await invii(page, "Carla");
  assert.notEqual(gettoni()[0], secondo);
  await contesto.close();
});

test("gettone: riaprendo l'app da un indirizzo, senza Indietro, l'invio rimasto senza risposta tiene il suo", async () => {
  const { page, contesto } = await apri("/banco", misure(1440), { attributi: "data-gettone" });
  await perso(page, contesto, "spesa 20");
  const primo = await sospeso(page);
  await dopo(2100);
  await page.goto(base + "/banco");
  stato.ricevuti = [];
  await invii(page, "spesa 20");
  assert.deepEqual(gettoni(), [primo]);
  assert.equal(await page.evaluate(() => sessionStorage.getItem("pindot-gettoni")), null, "arrivata la risposta, non è più in sospeso");
  await contesto.close();
});

test("gettone: a un altro utente con lo stesso contenuto ne tocca un altro; con una password è sempre nuovo", async () => {
  const { page, contesto } = await apri("/banco", misure(1440), { attributi: "data-gettone" });
  await perso(page, contesto, "Anna");
  const primo = await sospeso(page);
  await page.evaluate(() => document.body.setAttribute("data-utente", "8"));
  stato.ricevuti = [];
  await invii(page, "Anna");
  assert.notEqual(gettoni()[0], primo);

  await page.goto(base + "/banco");
  await page.fill("#segreta [name=p]", "parola");
  await contesto.setOffline(true);
  await page.click("#segreta button");
  await dopo(400);
  await contesto.setOffline(false);
  await page.goBack();
  await dopo(300);
  // solo quello di prima, ancora senza risposta: la pagina arrivata per un altro invio non lo butta
  assert.deepEqual(await page.evaluate(() => Object.values(JSON.parse(sessionStorage.getItem("pindot-gettoni"))).map((x) => x[0])), [primo]);
  await contesto.close();
});

test("un secondo modulo mandato mentre si aspetta: il suo pulsante resta in attesa, la sua risposta butta solo le sue cose", async () => {
  const { page, contesto } = await lento({ attributi: "data-gettone" });
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<form id="g" method="post" action="/salva"><input name="testo" aria-label="Testo"><button class="btn">Manda</button></form>'));
  await page.fill("#g [name=testo]", "Ciao");
  assert.deepEqual(await page.evaluate(async () => {
    const aspetta = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelector("#f [value=salva]").click();
    await aspetta(500);
    document.querySelector("#g button").click();
    await aspetta(300);
    return [document.querySelector("#g button").getAttribute("aria-busy")];
  }), ["true"]);
  await page.waitForURL("**/fatto");
  await dopo(300);
  const [primo, secondo] = gettoni();
  assert.equal(await copia(page), null, "la copia del secondo, arrivato, si butta");
  assert.deepEqual(await page.evaluate(() => Object.values(JSON.parse(sessionStorage.getItem("pindot-gettoni"))).map((x) => [x[0], x[2]])), [[primo, 0]], "resta solo quello del primo, senza risposta");
  stato.lento = 0;
  stato.ricevuti = [];
  await page.goto(base + "/banco");
  await invii(page, "Anna");
  assert.deepEqual(gettoni(), [primo]);
  await page.goto(base + "/banco");
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<form id="g" method="post" action="/salva"><input name="testo" aria-label="Testo"><button class="btn">Manda</button></form>'));
  await page.fill("#g [name=testo]", "Ciao");
  stato.ricevuti = [];
  await gesto(page, () => page.click("#g button"));
  assert.notEqual(gettoni()[0], secondo, "voluto di nuovo: gettone nuovo");
  await contesto.close();
});

test("gesti.invia: l'invio interrotto cambiando pagina tiene il suo gettone", async () => {
  const { page, contesto } = await apri("/banco");
  stato.lento = 1500;
  await page.evaluate(() => {
    window.gesti.invia("/salva", { method: "POST", body: "spesa 20" }).catch(() => {});
    setTimeout(() => { location.href = "/fatto"; }, 300);
  });
  await page.waitForURL("**/fatto");
  await dopo(1500);
  stato.lento = 0;
  await page.goto(base + "/banco");
  await page.evaluate(() => window.gesti.invia("/salva", { method: "POST", body: "spesa 20" }));
  const [primo, secondo] = stato.ricevuti.map((r) => r.testa["x-gettone"]);
  assert.equal(secondo, primo);
  await contesto.close();
});

test("gesti.invia: X-Gettone, lo stesso finché non arriva risposta; fetch resta quello del browser", async () => {
  const { page, contesto, errori } = await apri("/banco");
  assert.equal(await page.evaluate(() => /\[native code\]/.test(String(window.fetch))), true);
  const manda = (corpo, metodo = "POST") => page.evaluate(([c, m]) => window.gesti.invia("/salva", { method: m, body: c, headers: { "x-altro": "1" } }).then(() => "arrivata", () => "persa"), [corpo, metodo]);
  const testa = () => stato.ricevuti.map((r) => r.testa["x-gettone"]);
  await contesto.setOffline(true);
  assert.equal(await manda("si=1"), "persa");
  await contesto.setOffline(false);
  const inSospeso = await page.evaluate(() => Object.values(JSON.parse(sessionStorage.getItem("pindot-gettoni")))[0][0]);
  assert.equal(await manda("si=1"), "arrivata");
  assert.equal(await manda("si=1"), "arrivata");
  assert.equal(testa()[0], inSospeso);
  assert.notEqual(testa()[1], testa()[0]);
  assert.equal(stato.ricevuti[0].testa["x-altro"], "1");
  // la risposta di un altro gesto sullo stesso percorso butta quello in sospeso
  await contesto.setOffline(true);
  await manda("si=1");
  await contesto.setOffline(false);
  await manda("si=0");
  assert.equal(await page.evaluate(() => sessionStorage.getItem("pindot-gettoni")), "{}");
  let cade;
  await page.route("**/salva", (r) => r.request().postData() === "lento" ? new Promise((ok) => { cade = () => ok(r.abort()); }) : r.continue());
  const lento = manda("lento");
  await dopo();
  await manda("si=1");
  cade();
  assert.equal(await lento, "persa");
  assert.equal(await page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem("pindot-gettoni"))).length), 1);
  assert.equal(await page.evaluate(() => window.gesti.invia("/banco").then((r) => r.status)), 200);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("gettone: la risposta per una riga butta i suoi più vecchi, così lo stesso voto si rifà", async () => {
  const { page, contesto } = await apri("/righe", misure(1440), { attributi: "data-gettone" });
  stato.lento = 1500;
  // non gesto(): il primo invio, annullato dal secondo, farebbe cadere waitForNavigation
  await Promise.all([page.waitForEvent("load"), page.evaluate(() => {
    document.getElementById("v1").click();
    setTimeout(() => document.getElementById("v2").click(), 200);
  })]);
  await dopo(120);
  stato.lento = 0;
  await gesto(page, () => page.click("#n1"));
  await gesto(page, () => page.click("#v1"));
  const tutti = gettoni();
  assert.equal(tutti.length, 4);
  assert.notEqual(tutti[3], tutti[0]);
  await contesto.close();
});

test("gesti.invia: una risposta di errore tiene il gettone, come senza risposta", async () => {
  const { page, contesto } = await apri("/banco", misure(1440), { salva: "500" });
  const manda = () => page.evaluate(() => window.gesti.invia("/salva", { method: "POST", body: "t=A" }).then((r) => r.status));
  assert.equal(await manda(), 500);
  stato.salva = "ok";
  assert.equal(await manda(), 200);
  const [primo, secondo] = stato.ricevuti.map((r) => r.testa["x-gettone"]);
  assert.equal(secondo, primo);
  await contesto.close();
});

test("sessionStorage vietato o pieno: i gesti vanno lo stesso, senza errori", async () => {
  for (const guasto of ["vietato", "pieno"]) {
    azzera();
    const contesto = await amb.browser.newContext(misure(1440));
    await contesto.addInitScript((guasto) => {
      if (guasto === "vietato") Object.defineProperty(window, "sessionStorage", { get() { throw new DOMException("no", "SecurityError"); } });
      else Storage.prototype.setItem = () => { throw new DOMException("pieno", "QuotaExceededError"); };
    }, guasto);
    const page = await contesto.newPage();
    const errori = [];
    page.on("pageerror", (e) => errori.push(e.message));
    stato.attributi = "data-gettone";
    await page.goto(base + "/banco");
    await invii(page, "Anna");
    assert.equal(stato.ricevuti.length, 1, guasto);
    assert.match(gettoni()[0], /^[0-9a-f]{32}$/, guasto);
    await page.goto(base + "/banco");
    assert.equal(await page.evaluate(() => window.gesti.invia("/salva", { method: "POST", body: "a" }).then((r) => r.status)), 200, guasto);
    assert.deepEqual(errori, [], guasto);
    await contesto.close();
  }
});

// ---------- pagina del campionario (server statico) ----------

test("campionario: un filtro dell'esempio ricarica la pagina e il posto resta", async () => {
  const contesto = await amb.browser.newContext(misure(390));
  const page = await contesto.newPage();
  const errori = [];
  page.on("pageerror", (e) => errori.push(e.message));
  await page.goto(amb.url("campionario/pezzi/gesti.html"));
  const chip = page.locator("#es-posto a[href='?stato=aperte']");
  await scorri(page, 120);
  const y = await page.evaluate(() => Math.round(scrollY));
  await gesto(page, () => chip.tap());
  assert.equal(await page.evaluate(() => Math.round(scrollY)), y);
  assert.equal(await page.locator("#es-posto a[href='?stato=aperte']").getAttribute("aria-current"), "page");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("gesti.invia: POST e DELETE sullo stesso URL senza corpo mandano X-Gettone diversi", async () => {
  const { page, contesto } = await apri("/banco", misure(1440));
  const visti = [];
  await page.route("**/salva", (r) => {
    visti.push([r.request().method(), r.request().headers()["x-gettone"]]);
    r.fulfill({ status: 500, body: "errore" });
  });
  await page.evaluate(async () => {
    await window.gesti.invia("/salva", { method: "POST" });
    await window.gesti.invia("/salva", { method: "DELETE" });
    await window.gesti.invia("/salva", { method: "POST" });
  });
  assert.equal(visti.length, 3);
  assert.ok(visti[0][1] && visti[1][1] && visti[0][1] !== visti[1][1], `${visti[0][1]} vs ${visti[1][1]}`);
  assert.equal(visti[2][1], visti[0][1], "stesso metodo e URL riusa il gettone dopo 500");
  await contesto.close();
});

test("gettone: due campi data-cambia omonimi (RadioNodeList) si ignorano; select sensibile genera gettone nuovo", async () => {
  const { page, contesto } = await apri("/banco", misure(1440), { attributi: "data-gettone" });
  await page.evaluate(() => {
    const f = document.getElementById("f");
    for (const v of ["1", "2"]) f.insertAdjacentHTML("beforeend", `<input type="hidden" name="csrf" value="${v}" data-cambia>`);
  });
  await perso(page, contesto, "Anna");
  const primo = await sospeso(page);
  await page.evaluate(() => {
    const f = document.getElementById("f");
    for (const v of ["3", "4"]) f.insertAdjacentHTML("beforeend", `<input type="hidden" name="csrf" value="${v}" data-cambia>`);
  });
  stato.ricevuti = [];
  await invii(page, "Anna");
  assert.deepEqual(gettoni(), [primo], "due data-cambia omonimi non cambiano l'impronta");

  await page.goto(base + "/banco");
  await page.evaluate(() => {
    document.getElementById("f").insertAdjacentHTML("beforeend", '<select name="scad" autocomplete="cc-exp"><option selected>12/28</option></select>');
  });
  await perso(page, contesto, "Anna");
  const senzaSegreto = await page.evaluate(() => sessionStorage.getItem("pindot-gettoni"));
  assert.equal(senzaSegreto, null, "select autocomplete=cc-exp non salva l'impronta");
  await contesto.close();
});
