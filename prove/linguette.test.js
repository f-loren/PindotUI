// Linguette: aspetto, a capo, senza script, ruoli, indirizzo e Indietro, tastiera, pannelli chiusi (collegamenti e moduli), gruppi nati dopo.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/linguette.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const gruppo = (id, voci, altro = "data-viste") => `<div class="viste" id="${id}" ${altro} aria-label="${id}">${voci}</div>`;
const voce = (id, testo, altro = "") => `<a href="#${id}" ${altro}>${testo}</a>`;
const pannello = (id, dentro = `<p>Pannello ${id}</p>`) => `<section id="${id}">${dentro}</section>`;
const SEMPLICE = gruppo("g", voce("p1", "Soci") + voce("p2", "Quote") + voce("p3", "Uscite")) + pannello("p1") + pannello("p2") + pannello("p3");
const ALTO = `<div style="height:600px"></div>${SEMPLICE}<div style="height:2000px"></div>`;

// una pagina con solo la libreria, col corpo che si vuole
async function banco(html = SEMPLICE, { opzioni = misure(1440), hash = "", testa = "", prima = "" } = {}) {
  const contesto = await amb.browser.newContext(opzioni);
  const page = await contesto.newPage();
  const errori = [];
  page.on("pageerror", (e) => errori.push(e.message));
  if (prima) await page.addInitScript(prima);
  await page.route("**/banco*", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${testa}<link rel="icon" href="data:,"><link rel="stylesheet" href="/pindot/tema.css"><link rel="stylesheet" href="/pindot/pindot.css"><script src="/pindot/pindot.js" defer></script></head><body>${html}</body></html>` }));
  await page.goto(amb.url("banco" + hash));
  await page.evaluate(() => document.fonts.ready);
  return { page, contesto, errori, async fine() { assert.deepEqual(errori, []); await contesto.close(); } };
}

const aperte = (page) => page.evaluate(() => [...document.querySelectorAll('[role=tab][aria-selected="true"]')].map((a) => a.getAttribute("href").slice(1)));
const visibili = (page) => page.evaluate(() => [...document.querySelectorAll("section")].filter((s) => s.getClientRects().length).map((s) => s.id));
const dove = (page) => page.evaluate(() => [location.hash, history.length]);
// Indietro e Avanti fra voci della stessa pagina non ricaricano: si aspetta che il passo sia fatto
const indietro = async (page) => { await page.evaluate(() => history.back()); await page.waitForTimeout(150); };
const avanti = async (page) => { await page.evaluate(() => history.forward()); await page.waitForTimeout(150); };
const tab = (page, nome) => page.getByRole("tab", { name: nome, exact: true });
const stile = (page, selettore) => page.locator(selettore).evaluate((e) => {
  const s = getComputedStyle(e);
  return { fondo: s.backgroundColor, ombra: s.boxShadow, peso: s.fontWeight, scritta: s.color, angolo: s.borderTopLeftRadius };
});
const bianco = "rgb(255, 255, 255)", velo = "rgb(239, 237, 231)", trasparente = "rgba(0, 0, 0, 0)";

test("come la scelta: velo sotto, l'aperta bianca con l'ombra, stesso peso e angolo di mezza voce; ogni voce larga quanto la sua parola", async () => {
  const pagine = gruppo("n", voce("a", "Elenco", 'aria-current="page"') + voce("b", "Riepilogo dell’anno <small>7</small>") + voce("c", "Mese", 'aria-current="false"'), "");
  const { page, fine } = await banco(pagine + SEMPLICE);
  assert.equal((await stile(page, "#n")).fondo, velo);
  for (const g of ["#n", "#g"]) {
    assert.deepEqual(await stile(page, `${g}>a:nth-child(1)`), { fondo: bianco, ombra: "rgba(0, 0, 0, 0.14) 0px 1px 3px 0px", peso: "400", scritta: "rgb(28, 27, 25)", angolo: "18px" }, g);
    assert.equal((await stile(page, `${g}>a:nth-child(2)`)).fondo, trasparente, g);
    assert.equal((await stile(page, `${g}>a:nth-child(3)`)).ombra, "none", g);
  }
  const larghe = await page.locator("#n>a").evaluateAll((l) => l.map((a) => a.offsetWidth));
  assert.ok(larghe[1] > larghe[0] * 1.5, String(larghe));
  assert.ok((await page.locator("#n").evaluate((e) => e.offsetWidth)) < 700, "il velo sta attorno alle voci");
  assert.equal((await stile(page, "#n small")).scritta, "rgb(69, 68, 63)");
  // i collegamenti fra pagine restano collegamenti, e la cronologia non si tocca
  assert.equal(await page.locator("#n [role], #n[role], #n [tabindex]").count(), 0);
  await fine();
});

test("alte 36 col mouse e 44 col dito, larghe almeno altrettanto", async () => {
  for (const [w, alto] of [[1440, 36], [360, 44]]) {
    const { page, fine } = await banco(gruppo("g", voce("p1", "A") + voce("p2", "Quote")) + pannello("p1") + pannello("p2"), { opzioni: misure(w) });
    const r = await page.locator("#g>a").evaluateAll((l) => l.map((a) => [a.offsetWidth, a.offsetHeight]));
    assert.deepEqual(r.map((v) => v[1]), [alto, alto], String(w));
    assert.ok(r[0][0] >= alto, String(r));
    await fine();
  }
});

test("tante voci vanno a capo, niente scorre di lato, le parole intere non si spezzano", async () => {
  for (const w of [360, 390, 1440]) {
    for (const hash of ["", "#grande"]) {
      const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + hash), misure(w));
      const male = await page.evaluate(() => [...document.querySelectorAll(".viste")].flatMap((g) => {
        const esce = g.scrollWidth > g.clientWidth || g.getBoundingClientRect().right > g.parentElement.getBoundingClientRect().right + 0.5;
        const spezzate = [];
        const giro = document.createTreeWalker(g, NodeFilter.SHOW_TEXT);
        while (giro.nextNode()) for (const m of giro.currentNode.textContent.matchAll(/\S+/g)) {
          if (m[0].length > 30) continue;
          const r = document.createRange();
          r.setStart(giro.currentNode, m.index);
          r.setEnd(giro.currentNode, m.index + m[0].length);
          if (r.getClientRects().length > 1) spezzate.push(m[0]);
        }
        return esce || spezzate.length ? [`${g.getAttribute("aria-label")} ${esce ? "esce" : ""} ${spezzate}`] : [];
      }));
      assert.deepEqual(male, [], `${w}${hash}`);
      const righe = await page.locator('[aria-label="Parti dell’archivio"]>a').evaluateAll((l) => new Set(l.map((a) => a.offsetTop)).size);
      assert.ok(righe > 1, "le tante voci vanno a capo");
      await contesto.close();
    }
  }
  // anche dove il contenitore si misura sul contenuto: griglia, gruppo di campi, riga in linea
  for (const [apre, chiude] of [['<div style="display:grid">', "</div>"], ["<fieldset>", "</fieldset>"], ['<div style="display:inline-block">', "</div>"]]) {
    const { page, fine } = await banco(`${apre}${gruppo("g", voce("p1", "Precipitevolissimevolmenteprecipitevolissimevolmente"))}${chiude}${pannello("p1")}`, { opzioni: misure(360) });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360, apre);
    await fine();
  }
});

test("senza script: collegamenti ai paragrafi, tutti visibili", async () => {
  const { page, fine } = await banco(ALTO, { opzioni: misure(390, { javaScriptEnabled: false }) });
  assert.deepEqual(await visibili(page), ["p1", "p2", "p3"]);
  assert.equal(await page.getByRole("link", { name: "Quote" }).count(), 1);
  await page.getByRole("link", { name: "Quote" }).tap();
  assert.equal((await dove(page))[0], "#p2");
  assert.deepEqual(await visibili(page), ["p1", "p2", "p3"]);
  await fine();
});

test("con lo script: ruoli, legami, un solo passo di Tab, pannello col fuoco solo se dentro non c'è niente", async () => {
  const html = gruppo("g", voce("p1", "Soci") + voce("p2", "Quote")) + pannello("p1") + pannello("p2", '<p><a href="/x">Uno</a></p>') + '<button class="btn">Dopo</button>';
  const { page, fine } = await banco(html);
  const r = await page.evaluate(() => ({
    gruppo: document.getElementById("g").getAttribute("role"),
    voci: [...document.querySelectorAll("#g>a")].map((a) => [a.getAttribute("role"), a.getAttribute("aria-selected"), a.getAttribute("aria-controls"), a.tabIndex]),
    pannelli: [...document.querySelectorAll("section")].map((s) => [s.getAttribute("role"), s.getAttribute("aria-labelledby") === document.querySelector(`[aria-controls="${s.id}"]`).id, s.getAttribute("tabindex"), s.hidden]),
  }));
  assert.deepEqual(r, {
    gruppo: "tablist",
    voci: [["tab", "true", "p1", 0], ["tab", "false", "p2", -1]],
    pannelli: [["tabpanel", true, "0", false], ["tabpanel", true, null, true]],
  });
  const fuoco = () => page.evaluate(() => document.activeElement.textContent.trim());
  await page.keyboard.press("Tab");
  assert.equal(await fuoco(), "Soci");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "p1");
  assert.equal(await page.locator("#p1").evaluate((e) => getComputedStyle(e).outlineStyle), "solid");
  // il contenuto cambia: il pannello che ora ha un comando non prende più il fuoco, quello svuotato sì
  await page.evaluate(() => { document.getElementById("p1").innerHTML = "<button>Ora c’è</button>"; document.getElementById("p2").innerHTML = "<p hidden><a href='/y'>nascosto</a></p>"; });
  assert.deepEqual(await page.locator("section").evaluateAll((l) => l.map((s) => s.getAttribute("tabindex"))), [null, "0"]);
  await fine();
});

test("la linguetta iniziale è quella scritta nell'HTML, con aria-current o aria-selected", async () => {
  for (const segno of ['aria-current="page"', 'aria-selected="true"']) {
    const { page, fine } = await banco(gruppo("g", voce("p1", "Soci") + voce("p2", "Quote", segno)) + pannello("p1") + pannello("p2"));
    assert.deepEqual([await aperte(page), await visibili(page)], [["p2"], ["p2"]], segno);
    await tab(page, "Soci").click();
    assert.equal(await page.locator("#g>a[aria-current]").count(), 0, "non restano due voci segnate");
    assert.equal((await stile(page, "#g>a:nth-child(2)")).fondo === bianco, false);
    await indietro(page);
    assert.deepEqual(await aperte(page), ["p2"], "senza # si torna a quella");
    await fine();
  }
});

test("clic e tocco: cambiano pannello senza scorrere e aggiungono un passo; Indietro e Avanti rimettono la linguetta", async () => {
  for (const w of [1440, 390]) {
    const { page, fine } = await banco(ALTO, { opzioni: misure(w) });
    await page.evaluate(() => scrollTo(0, 400));
    const [, passi] = await dove(page);
    const tocca = (n) => tab(page, n)[w < 760 ? "tap" : "click"]();
    await tocca("Quote");
    assert.deepEqual([await aperte(page), await visibili(page), await dove(page), await page.evaluate(() => scrollY)], [["p2"], ["p2"], ["#p2", passi + 1], 400]);
    await tocca("Quote"); // già aperta: nessun passo in più
    await tocca("Uscite");
    assert.deepEqual(await dove(page), ["#p3", passi + 2]);
    await indietro(page);
    assert.deepEqual([await aperte(page), (await dove(page))[0]], [["p2"], "#p2"]);
    await indietro(page);
    assert.deepEqual([await aperte(page), await visibili(page), (await dove(page))[0]], [["p1"], ["p1"], ""]);
    await avanti(page);
    await avanti(page);
    assert.deepEqual(await aperte(page), ["p3"]);
    // il fuoco segue la linguetta con Indietro, ma dopo un tocco o un clic senza anello
    await tocca("Quote");
    await indietro(page);
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), "none", `${w}: anello`);
    await fine();
  }
});

test("aperta con #id si parte da lì, con le linguette in vista; ricaricando resta; un # dentro un pannello lo apre e ci arriva", async () => {
  const html = `<div style="height:600px"></div>${gruppo("g", voce("p1", "Soci") + voce("p2", "Quote"))}${pannello("p1")}<div>${pannello("p2", '<div style="height:900px"></div><p id="fondo">Fondo</p>')}</div><div style="height:2000px"></div>`;
  let b = await banco(html, { hash: "#p2" });
  await b.page.waitForTimeout(200);
  assert.deepEqual(await aperte(b.page), ["p2"]);
  assert.ok((await b.page.locator("#g").boundingBox()).y >= 0, "le linguette non restano sopra lo schermo");
  await b.page.reload();
  assert.deepEqual(await aperte(b.page), ["p2"]);
  await b.fine();
  b = await banco(html, { hash: "#fondo" });
  await b.page.waitForTimeout(200);
  assert.deepEqual(await aperte(b.page), ["p2"]);
  const y = (await b.page.locator("#fondo").boundingBox()).y;
  assert.ok(y >= 0 && y < 844, String(y));
  await b.fine();
});

test("frecce, Inizio e Fine spostano e aprono, in giro; una serie vale un passo solo; Spazio e Invio aprono", async () => {
  const { page, fine } = await banco();
  const [, passi] = await dove(page);
  const stato = async () => [...(await aperte(page)), await page.evaluate(() => document.activeElement.getAttribute("href")), (await dove(page))[1] - passi];
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await stato(), ["p2", "#p2", 1]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight"); // in giro
  await page.keyboard.press("End");
  assert.deepEqual(await stato(), ["p3", "#p3", 1]);
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowLeft");
  assert.deepEqual(await stato(), ["p3", "#p3", 1]);
  await indietro(page);
  assert.deepEqual(await aperte(page), ["p1"], "tutta la serie in un Indietro");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("href")), "#p1", "il fuoco segue");
  await avanti(page);
  await page.keyboard.press("ArrowLeft");
  assert.deepEqual(await stato(), ["p2", "#p2", 2], "dopo Indietro comincia un'altra serie");
  // uscendo dal gruppo la serie è finita
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("ArrowLeft");
  assert.deepEqual(await stato(), ["p1", "#p1", 3]);
  // e anche dopo un clic
  await tab(page, "Soci").click();
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await stato(), ["p2", "#p2", 4]);
  // Spazio e Invio su una linguetta col fuoco ma non aperta
  for (const tasto of ["Space", "Enter"]) {
    await tab(page, "Soci").click();
    await tab(page, "Uscite").focus();
    const y = await page.evaluate(() => scrollY);
    await page.keyboard.press(tasto);
    assert.deepEqual([await aperte(page), await page.evaluate(() => scrollY)], [["p3"], y], tasto);
  }
  await fine();
});

test("da destra a sinistra le frecce si invertono; Alt+freccia resta del browser; su e giù scorrono la pagina", async () => {
  const { page, fine } = await banco(`<div dir="rtl">${SEMPLICE}</div><div style="height:3000px"></div>`);
  await tab(page, "Soci").focus();
  await page.keyboard.press("ArrowLeft");
  assert.deepEqual(await aperte(page), ["p2"]);
  const presi = await page.evaluate(() => ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].map((key) => {
    const e = new KeyboardEvent("keydown", { key, altKey: key !== "ArrowUp" && key !== "ArrowDown", bubbles: true, cancelable: true });
    document.activeElement.dispatchEvent(e);
    return e.defaultPrevented;
  }));
  assert.deepEqual(presi, [false, false, false, false, false]);
  assert.deepEqual(await aperte(page), ["p2"]);
  await fine();
});

test("con ctrl, cmd, maiusc, alt o col tasto centrale il collegamento resta del browser", async () => {
  const { page, fine } = await banco();
  await page.evaluate(() => {
    window.presi = [];
    window.addEventListener("click", (e) => { window.presi.push(e.defaultPrevented); e.preventDefault(); }); // e non si apre niente
  });
  const mods = process.platform === "darwin" ? ["Meta", "Shift", "Alt"] : ["Control", "Meta", "Shift", "Alt"];
  for (const m of mods) await tab(page, "Quote").click({ modifiers: [m] });
  if (process.platform === "darwin") {
    await tab(page, "Quote").evaluate((a) => a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true })));
  }
  await tab(page, "Quote").click({ button: "middle" });
  assert.deepEqual(await page.evaluate(() => window.presi), [false, false, false, false]);
  assert.deepEqual([await aperte(page), (await dove(page))[0]], [["p1"], ""]);
  await fine();
});

test("spente, con aria-disabled o senza href: si saltano, non si aprono e non si aprono dall'indirizzo", async () => {
  const voci = voce("p1", "Soci") + "<a>Bozze</a>" + voce("p2", "Quote", 'aria-disabled="true"') + voce("p3", "Uscite");
  const { page, fine } = await banco(gruppo("g", voci) + pannello("p1") + pannello("p2", '<p id="dentro">x</p>') + pannello("p3") + '<a href="#dentro">vai</a>', { hash: "#p2" });
  assert.deepEqual(await aperte(page), ["p1"]);
  assert.equal(await page.locator("#g>a").nth(1).getAttribute("aria-disabled"), "true");
  assert.equal((await page.locator("#g>a").nth(1).evaluate((e) => getComputedStyle(e).opacity)), "0.4");
  await tab(page, "Quote").click({ force: true });
  await page.getByRole("link", { name: "vai" }).click();
  assert.deepEqual([await aperte(page), await visibili(page)], [["p1"], ["p1"]]);
  await tab(page, "Soci").focus();
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await aperte(page), ["p3"]);
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await aperte(page), ["p1"]);
  // il clic le dà il fuoco: da lì la freccia va alla vicina nel suo verso
  for (const [tasto, attesa] of [["ArrowRight", "p3"], ["ArrowLeft", "p1"], ["Home", "p1"], ["End", "p3"]]) {
    await tab(page, attesa === "p1" ? "Uscite" : "Soci").click();
    await tab(page, "Quote").click({ force: true });
    await page.keyboard.press(tasto);
    assert.deepEqual([await aperte(page), await page.evaluate(() => document.activeElement.getAttribute("href"))], [[attesa], "#" + attesa], tasto);
  }
  // riaccesa dall'app: torna una linguetta come le altre
  await page.evaluate(() => document.querySelector("#g>a:nth-child(2)").setAttribute("href", "#p3"));
  assert.equal(await page.locator("#g>a").nth(1).getAttribute("aria-disabled"), null);
  await fine();
});

test("più gruppi: ognuno per sé, Indietro torna com'era, un # che non è suo non lo cambia", async () => {
  const altro = gruppo("h", voce("q1", "Elenco") + voce("q2", "Mese")) + pannello("q1") + pannello("q2") + '<h2 id="note">Note</h2><a href="#note">alle note</a><a href="#">in cima</a><a href="#q1">all’elenco</a>';
  const { page, fine } = await banco(SEMPLICE + altro);
  await tab(page, "Quote").click();
  await tab(page, "Mese").click();
  assert.deepEqual(await aperte(page), ["p2", "q2"]);
  await indietro(page);
  assert.deepEqual(await aperte(page), ["p2", "q1"]);
  await indietro(page);
  assert.deepEqual(await aperte(page), ["p1", "q1"]);
  await avanti(page);
  await avanti(page);
  assert.deepEqual(await aperte(page), ["p2", "q2"]);
  for (const nome of ["alle note", "in cima"]) {
    await page.getByRole("link", { name: nome }).click();
    assert.deepEqual(await aperte(page), ["p2", "q2"], nome);
  }
  await page.reload(); // l'indirizzo ne nomina uno solo: l'altro torna dalla cronologia
  assert.deepEqual(await aperte(page), ["p2", "q2"]);
  await page.getByRole("link", { name: "all’elenco" }).click();
  assert.deepEqual(await aperte(page), ["p2", "q1"]);
  await indietro(page);
  assert.deepEqual(await aperte(page), ["p2", "q2"]);
  await page.evaluate(() => { location.hash = "p3"; });
  await page.waitForTimeout(100);
  assert.deepEqual(await aperte(page), ["p3", "q2"]);
  await fine();
});

test("un gruppo dentro un pannello: un # in fondo apre tutti e due, le frecce di uno non muovono l'altro", async () => {
  const dentro = gruppo("h", voce("q1", "Elenco") + voce("q2", "Mese")) + pannello("q1") + pannello("q2", '<p id="giorno">Giorno</p>');
  const html = gruppo("g", voce("p1", "Soci") + voce("p2", "Quote")) + pannello("p1", '<a href="#giorno">al giorno</a>') + pannello("p2", dentro);
  let b = await banco(html);
  assert.equal(await b.page.locator("#h>a[role=tab]").count(), 2, "pronto anche da chiuso");
  await b.page.getByRole("link", { name: "al giorno" }).click();
  assert.deepEqual([await aperte(b.page), await visibili(b.page)], [["p2", "q2"], ["p2", "q2"]]);
  await tab(b.page, "Mese").focus();
  await b.page.keyboard.press("ArrowLeft");
  assert.deepEqual(await aperte(b.page), ["p2", "q1"]);
  await indietro(b.page);
  await indietro(b.page);
  assert.deepEqual(await aperte(b.page), ["p1", "q1"]);
  await b.fine();
  b = await banco(html, { hash: "#giorno" });
  assert.deepEqual(await aperte(b.page), ["p2", "q2"]);
  await b.fine();
});

test("un campo non valido in un pannello chiuso: si apre il primo e il campo prende il fuoco", async () => {
  const campo = (id, extra = "") => `<div class="fld"><label class="fld-l" for="${id}">${id}</label><input class="inp" id="${id}" required ${extra}></div>`;
  const html = `<form>${gruppo("g", voce("a", "A") + voce("b", "B") + voce("c", "C"))}${pannello("a", campo("uno", 'value="1"'))}${pannello("b", campo("due"))}${pannello("c", campo("tre"))}<button class="btn">Invia</button></form>`;
  const { page, fine } = await banco(html);
  const stato = () => page.evaluate(() => [document.activeElement.id, location.search]);
  await page.getByRole("button", { name: "Invia" }).click();
  assert.deepEqual([await aperte(page), await stato()], [["b"], ["due", ""]]);
  // anche con Invio da un campo di un altro pannello
  await tab(page, "A").click();
  await page.locator("#uno").press("Enter");
  assert.deepEqual([await aperte(page), await stato()], [["b"], ["due", ""]]);
  await fine();
});

test("con l'elenco degli errori: il pannello del primo si apre, e dall'elenco si arriva al campo anche in un altro", async () => {
  const campo = (id) => `<div class="fld"><label class="fld-l" for="${id}">${id}</label><input class="inp" id="${id}" required></div>`;
  const html = `<form data-errori="Manca qualcosa">${gruppo("g", voce("a", "A") + voce("b", "B") + voce("c", "C"))}${pannello("a")}${pannello("b", campo("due"))}${pannello("c", campo("tre"))}<button class="btn">Invia</button></form>`;
  const { page, fine } = await banco(html);
  await page.getByRole("button", { name: "Invia" }).click();
  await page.waitForTimeout(100);
  assert.deepEqual(await aperte(page), ["b"]);
  assert.equal(await page.evaluate(() => document.activeElement.className), "err blocco");
  const passi = (await dove(page))[1];
  await page.getByRole("link", { name: "Compila «tre»." }).click();
  assert.deepEqual([await aperte(page), await page.evaluate(() => document.activeElement.id), (await dove(page))[1]], [["c"], "tre", passi]);
  await fine();
});

test("gruppi e pannelli nati dopo valgono; quello aperto resta se la pagina cambia o si ridisegna", async () => {
  const { page, fine } = await banco("<main></main>", { hash: "#p2" });
  await page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, gruppo("g", voce("p1", "Soci") + voce("p2", "Quote")) + pannello("p1"));
  assert.deepEqual(await aperte(page), ["p1"]);
  await page.evaluate((h) => { document.querySelector("main").insertAdjacentHTML("beforeend", h); }, pannello("p2"));
  assert.deepEqual([await aperte(page), await visibili(page)], [["p1"], ["p1"]], "il pannello arrivato dopo nasce chiuso");
  await tab(page, "Quote").click();
  await page.evaluate((h) => { document.body.appendChild(document.createElement("p")); document.querySelector("main").innerHTML = h; }, gruppo("g", voce("p1", "Soci") + voce("p2", "Quote")) + pannello("p1") + pannello("p2"));
  assert.deepEqual([await aperte(page), await visibili(page)], [["p2"], ["p2"]]);
  // l'app aggiunge un passo suo e cambia la pagina: la linguetta aperta resta
  await page.evaluate(() => { history.pushState({ app: 1 }, "", location.pathname); document.body.appendChild(document.createElement("p")); });
  assert.deepEqual(await aperte(page), ["p2"]);
  await page.evaluate((h) => { document.querySelector("main").insertAdjacentHTML("beforeend", h); }, gruppo("h", voce("q1", "Elenco")) + pannello("q1") + pannello("libero"));
  assert.deepEqual(await aperte(page), ["p2", "q1"]);
  await fine();
});

test("ridisegnato solo il gruppo (un conto cambiato), i pannelli tengono il nome; quello scritto dalla pagina resta", async () => {
  const voci = (n) => gruppo("g", voce("p1", `Soci <small>${n}</small>`) + voce("p2", "Quote"));
  const { page, fine } = await banco(`<div id="c">${voci(3)}</div>${pannello("p1")}<h2 id="mio">Le quote</h2><section id="p2" aria-labelledby="mio">x</section>`);
  await page.evaluate((h) => { document.getElementById("c").innerHTML = h; }, voci(4));
  assert.equal(await page.getByRole("tabpanel", { name: "Soci 4" }).count(), 1);
  await tab(page, "Quote").click();
  assert.equal(await page.getByRole("tabpanel", { name: "Le quote" }).count(), 1);
  // anche il nome che l'app scrive dopo l'avvio
  await page.evaluate(() => { const h = document.body.appendChild(document.createElement("h2")); h.id = "dopo"; h.textContent = "I soci"; document.getElementById("p1").setAttribute("aria-labelledby", "dopo"); });
  await tab(page, "Soci 4").click();
  assert.equal(await page.getByRole("tabpanel", { name: "I soci" }).count(), 1, "nome scritto dopo");
  await fine();
});

test("un gruppo nato dopo parte da ciò che dice l'indirizzo", async () => {
  const { page, fine } = await banco("<main></main>", { hash: "#p2" });
  await page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, SEMPLICE);
  assert.deepEqual(await aperte(page), ["p2"]);
  await fine();
});

test("lo stato dell'app nella cronologia resta; con <base> l'indirizzo non cambia pagina", async () => {
  let b = await banco(SEMPLICE, { prima: "history.replaceState({ mio: 1 }, '')", testa: '<base href="/altrove/">' });
  assert.equal(await b.page.evaluate(() => history.state.mio), 1);
  await tab(b.page, "Quote").click();
  assert.deepEqual(await b.page.evaluate(() => [location.pathname, location.hash]), ["/banco", "#p2"]);
  await b.fine();
  b = await banco(SEMPLICE, { prima: "history.replaceState('testo', '')" });
  assert.equal(await b.page.evaluate(() => history.state), "testo");
  await b.fine();
  b = await banco(SEMPLICE, { prima: "history.replaceState([1, 2], '')" });
  assert.deepEqual(await b.page.evaluate(() => history.state), [1, 2]);
  await b.fine();
  // senza linguette a pannelli la cronologia non si tocca
  b = await banco(gruppo("n", voce("a", "Elenco"), ""));
  assert.equal(await b.page.evaluate(() => history.state), null);
  await b.fine();
});

test("la pressione stringe a .97; con «movimento ridotto» no; le spente no", async () => {
  for (const [ridotto, atteso] of [["no-preference", "matrix(0.97, 0, 0, 0.97, 0, 0)"], ["reduce", "none"]]) {
    const { page, fine } = await banco(gruppo("g", voce("p1", "Soci") + voce("p2", "Quote") + "<a>Bozze</a>") + pannello("p1") + pannello("p2"), { opzioni: misure(1440, { reducedMotion: ridotto }) });
    for (const [n, come] of [[2, atteso], [3, "none"]]) {
      const a = page.locator(`#g>a:nth-child(${n})`);
      const r = await a.boundingBox();
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(250);
      assert.equal(await a.evaluate((e) => getComputedStyle(e).transform), come, `${ridotto} ${n}`);
      await page.mouse.up();
    }
    await fine();
  }
});

test("una voce lunga si apre anche premendo sul bordo: stringendosi non perde il clic", async () => {
  const { page, fine } = await banco(gruppo("g", voce("p1", "Soci") + voce("p2", "Rinnovo dell’iscrizione annuale al coordinamento interprovinciale")) + pannello("p1") + pannello("p2"));
  const lunga = page.locator("#g>a:nth-child(2)");
  const r = await lunga.boundingBox();
  assert.ok(r.width > 400, String(r.width));
  for (const [x, y] of [[r.x + 2, r.y + r.height / 2], [r.x + r.width - 2, r.y + r.height / 2], [r.x + r.width / 2, r.y + 0.3], [r.x + r.width / 2, r.y + r.height - 0.3]]) {
    await tab(page, "Soci").click();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(250);
    await page.mouse.up();
    assert.deepEqual(await aperte(page), ["p2"], `${x - r.x} ${y - r.y}`);
  }
  await fine();
});

test("col mouse sopra una voce chiusa si scurisce; l'aperta, le spente e il dito no", async () => {
  for (const w of [1440, 390]) {
    const { page, fine } = await banco(gruppo("g", voce("p1", "Soci") + voce("p2", "Quote") + "<a>Bozze</a>") + pannello("p1") + pannello("p2"), { opzioni: misure(w) });
    for (const [n, cambia] of [[2, true], [1, false], [3, false]]) {
      const prima = (await stile(page, `#g>a:nth-child(${n})`)).fondo;
      await page.locator(`#g>a:nth-child(${n})`).hover({ force: true });
      await page.waitForTimeout(250);
      assert.equal((await stile(page, `#g>a:nth-child(${n})`)).fondo !== prima, cambia && w > 760, `${w} ${n}`);
    }
    await fine();
  }
});

test("colori forzati: il gruppo ha il contorno, l'aperta si distingue, la spenta è grigia", async () => {
  for (const colorScheme of ["light", "dark"]) {
    const html = gruppo("g", voce("p1", "Soci <small>3</small>") + voce("p2", "Quote") + voce("p3", "Uscite <small>1</small>", 'aria-disabled="true"') + "<a>Bozze</a>") + pannello("p1") + pannello("p2") + pannello("p3");
    const { page, fine } = await banco(html, { opzioni: misure(1440, { forcedColors: "active", colorScheme }) });
    const r = await page.evaluate(() => {
      const p = document.body.appendChild(document.createElement("i"));
      p.style.cssText = "forced-color-adjust:none;background:Highlight;color:GrayText";
      const s = (e) => getComputedStyle(e);
      return {
        sistema: [s(p).backgroundColor, s(p).color], bordo: s(document.getElementById("g")).borderTopWidth,
        fondi: [...document.querySelectorAll("#g>a")].map((a) => s(a).backgroundColor),
        spente: [...document.querySelectorAll("#g>a:nth-child(n+3), #g>a:nth-child(3) small")].map((a) => [s(a).color, s(a).opacity]),
      };
    });
    assert.equal(r.bordo, "1px");
    assert.equal(r.fondi[0], r.sistema[0], colorScheme);
    assert.notEqual(r.fondi[1], r.sistema[0], colorScheme);
    assert.deepEqual(r.spente, [[r.sistema[1], "1"], [r.sistema[1], "1"], [r.sistema[1], "1"]], colorScheme);
    await fine();
  }
});

test("il modulo del campionario: «Invia» apre il pannello col dato che manca", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(390));
  await page.getByRole("button", { name: "Invia" }).tap();
  await page.waitForTimeout(100);
  assert.equal(await page.getByRole("textbox", { name: "Email" }).isVisible(), true);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("gruppi dentro una zona aria-live dell'app, anche ridisegnati: un pannello solo", async () => {
  const { page, fine } = await banco('<main aria-live="polite"></main>');
  for (const giro of [1, 2]) {
    await page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, SEMPLICE);
    await page.waitForTimeout(100);
    assert.deepEqual([await visibili(page), await aperte(page)], [["p1"], ["p1"]], `giro ${giro}`);
  }
  await fine();
});

test("data-foglio verso una finestra in un pannello chiuso: il pannello si apre, poi la finestra", async () => {
  const finestra = '<dialog class="foglio" id="d" aria-label="Nuovo"><div class="sh-body">Nuovo socio</div></dialog>';
  for (const comando of ['<a class="btn" href="#d" data-foglio="d">Nuovo</a>', '<button type="button" class="btn" data-foglio="d">Nuovo</button>']) {
    const { page, fine } = await banco(comando + gruppo("g", voce("p1", "Soci") + voce("p2", "Date")) + pannello("p1") + pannello("p2", finestra));
    await page.locator(".btn").click();
    assert.ok(await page.locator("#d").evaluate((d) => d.matches(":modal") && d.getClientRects().length > 0), comando);
    assert.deepEqual([await aperte(page), (await dove(page))[0]], [["p2"], ""], comando);
    await fine();
  }
});

test("data-foglio verso una finestra che resterebbe nascosta (linguetta spenta, sezione chiusa): non blocca la pagina", async () => {
  const finestra = '<dialog class="foglio" id="d" aria-label="Nuovo"><div class="sh-body">Nuovo socio</div></dialog>';
  const comando = '<button type="button" class="btn" data-foglio="d">Nuovo</button>';
  for (const [caso, html] of [
    ["spenta", gruppo("g", voce("p1", "Soci") + voce("p2", "Date", 'aria-disabled="true"')) + pannello("p1") + pannello("p2", finestra)],
    ["sezione", `<details class="sezione"><summary>Altro</summary>${finestra}</details>`],
  ]) {
    const { page, fine } = await banco(comando + html);
    await page.locator(".btn").click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator("dialog[open]").count(), 0, caso);
    await fine();
  }
});

test("chiudendo il pannello si chiude anche la finestra che ci sta dentro: Indietro e un collegamento non lasciano la pagina bloccata", async () => {
  const dentro = '<button type="button" class="btn" data-foglio="d">Giorno</button><dialog class="foglio" id="d" aria-label="Giorno"><div class="sh-body"><a href="#p1">ai soci</a></div></dialog>';
  const html = gruppo("g", voce("p1", "Soci") + voce("p2", "Date")) + pannello("p1") + pannello("p2", dentro);
  for (const w of [1440, 390]) {
    for (const come of ["indietro", "collegamento"]) {
      const { page, fine } = await banco(html, { opzioni: misure(w) });
      const premi = (l) => l[w < 760 ? "tap" : "click"]({ timeout: 3000 });
      await premi(tab(page, "Date"));
      await premi(page.getByRole("button", { name: "Giorno" }));
      if (come === "indietro") await indietro(page);
      else await premi(page.getByRole("link", { name: "ai soci" }));
      await page.waitForTimeout(150);
      assert.deepEqual([await aperte(page), await page.locator("dialog:modal").count()], [["p1"], 0], `${w} ${come}`);
      await premi(tab(page, "Date"));
      assert.deepEqual(await aperte(page), ["p2"], `${w} ${come}: la pagina si usa`);
      await fine();
    }
  }
});

test("dentro una finestra le linguette non toccano indirizzo né cronologia: un Indietro solo torna alla pagina di prima", async () => {
  const dentro = gruppo("s", voce("s1", "Dati") + voce("s2", "Quota")) + pannello("s1") + pannello("s2");
  const html = `<button type="button" class="btn" data-foglio="d">Socio</button><dialog class="foglio" id="d" aria-label="Socio"><div class="sh-body">${dentro}</div><div class="sh-foot"><button type="button" class="btn" data-chiudi>Annulla</button></div></dialog>`;
  const { page, fine } = await banco(html);
  const stato = () => page.evaluate(() => [location.hash, history.length, JSON.stringify(history.state)]);
  const prima = await stato();
  await page.getByRole("button", { name: "Socio" }).click();
  await tab(page, "Quota").click();
  assert.deepEqual([await aperte(page), await stato()], [["s2"], prima], "clic");
  await tab(page, "Quota").press("ArrowLeft");
  await tab(page, "Dati").press("ArrowRight");
  assert.deepEqual([await aperte(page), await stato()], [["s2"], prima], "frecce");
  await page.getByRole("button", { name: "Annulla" }).click();
  await fine();
  // con una pagina di prima: un passo indietro solo, e la linguetta nella finestra resta dov'era
  const b = await banco(html);
  await b.page.evaluate(() => history.pushState(null, "", "/banco?qui"));
  await b.page.getByRole("button", { name: "Socio" }).click();
  await tab(b.page, "Quota").click();
  await tab(b.page, "Dati").click();
  await tab(b.page, "Quota").click();
  await b.page.getByRole("button", { name: "Annulla" }).click();
  await indietro(b.page);
  assert.equal(await b.page.evaluate(() => location.search), "");
  assert.deepEqual(await aperte(b.page), ["s2"]);
  await b.fine();
  // un # che nomina un pannello della finestra continua ad aprirlo
  const c = await banco(html);
  await c.page.evaluate(() => { location.hash = "s2"; });
  await c.page.waitForTimeout(100);
  assert.deepEqual(await aperte(c.page), ["s2"]);
  await c.fine();
});

test("dentro una finestra l'app ridisegna il gruppo, o tutto: resta aperta la linguetta di prima", async () => {
  const voci = (n) => gruppo("s", voce("s1", "Dati") + voce("s2", "Quota") + voce("s3", `Note <small>${n}</small>`));
  const corpo = (n) => voci(n) + pannello("s1") + pannello("s2") + pannello("s3");
  const { page, fine } = await banco(`<button type="button" class="btn" data-foglio="d">Socio</button><dialog class="foglio" id="d" aria-label="Socio"><div class="sh-body" id="c">${corpo(2)}</div></dialog>`);
  await page.getByRole("button", { name: "Socio" }).click();
  await tab(page, "Note 2").click();
  await page.evaluate((h) => { document.getElementById("s").outerHTML = h; }, voci(3));
  assert.deepEqual(await aperte(page), ["s3"], "solo il gruppo");
  await page.evaluate((h) => { document.getElementById("c").innerHTML = h; }, corpo(4));
  assert.deepEqual(await aperte(page), ["s3"], "gruppo e pannelli");
  await fine();
});

test("una vista nuova con le stesse linguette parte da aria-current o dalla prima, non da quella aperta nella vista di prima", async () => {
  const { page, fine } = await banco(SEMPLICE);
  await tab(page, "Quote").click();
  const cambia = (indirizzo, html) => page.evaluate(([i, h]) => { history.pushState(null, "", i); document.querySelector(".viste").parentNode.innerHTML = h; }, [indirizzo, html]);
  await cambia("?z=3", SEMPLICE);
  assert.deepEqual(await aperte(page), ["p1"]);
  await fine();
});

test("un gruppo nato nello stesso giro del # che lo nomina ricorda lo stesso la sua linguetta iniziale", async () => {
  const { page, fine } = await banco(SEMPLICE);
  await page.evaluate((h) => { document.body.insertAdjacentHTML("beforeend", h); location.hash = "n1"; },
    gruppo("n", voce("n1", "Primo") + voce("n2", "Secondo", 'aria-current="true"')) + pannello("n1") + pannello("n2"));
  await page.waitForTimeout(100);
  assert.deepEqual(await aperte(page), ["p1", "n1"]);
  await indietro(page);
  assert.deepEqual(await aperte(page), ["p1", "n2"]);
  await fine();
});

test("Indietro e Avanti lasciano il fuoco sulla linguetta aperta, anche se il browser l'ha tolto prima di popstate", async () => {
  // Chromium sposta il fuoco sul pannello dopo popstate; WebKit e Firefox lo tolgono prima (qui con un blur)
  const toglie = "addEventListener('popstate', () => document.activeElement.blur())";
  const stato = (page) => page.evaluate(() => { const e = document.activeElement; return [e.getAttribute("href") || e.id || e.tagName, getComputedStyle(e).outlineStyle]; });
  for (const w of [1440, 390]) {
    for (const prima of ["", toglie]) {
      const { page, fine } = await banco(SEMPLICE, { opzioni: misure(w), prima });
      const dove = `${w} ${prima ? "tolto prima" : "Chromium"}`;
      const tocca = (n) => tab(page, n)[w < 760 ? "tap" : "click"]();
      await tocca("Quote");
      await tocca("Uscite");
      await indietro(page);
      assert.deepEqual(await stato(page), ["#p2", "none"], `${dove}: Indietro`);
      await avanti(page);
      assert.deepEqual(await stato(page), ["#p3", "none"], `${dove}: Avanti`);
      await indietro(page);
      await indietro(page); // fino alla voce senza #
      assert.deepEqual(await stato(page), ["#p1", "none"], `${dove}: senza #`);
      await page.keyboard.press("ArrowRight");
      assert.deepEqual([await aperte(page), (await stato(page))[0]], [["p2"], "#p2"], `${dove}: freccia`);
      await fine();
    }
  }
  // con la tastiera l'anello resta
  const { page, fine } = await banco(SEMPLICE, { prima: toglie });
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await indietro(page);
  assert.deepEqual(await stato(page), ["#p1", "solid"]);
  await fine();
});

test("Indietro non ruba il fuoco a chi stava altrove", async () => {
  const html = SEMPLICE + '<button type="button" class="btn" id="altro">Altro</button><p id="testo">Testo</p>';
  for (const dove of ["#altro", "#testo"]) {
    const { page, fine } = await banco(html, { prima: "addEventListener('popstate', () => document.activeElement.blur())" });
    await tab(page, "Quote").click();
    await page.locator(dove).click(); // un altro comando, o un punto senza niente (il fuoco va alla pagina)
    await indietro(page);
    assert.equal(await page.evaluate(() => document.activeElement.matches("[role=tab]")), false, dove);
    assert.deepEqual(await aperte(page), ["p1"]);
    await fine();
  }
});

test("collegamenti spenti, in attesa, con conferma o annullati dall'app non aprono il pannello", async () => {
  const html = SEMPLICE +
    '<a class="btn" id="spento" href="#p2" aria-disabled="true">Spento</a>' +
    '<a class="btn" id="attesa" href="#p2" aria-busy="true">Attesa</a>' +
    '<a class="btn" id="conferma" href="#p2" data-conferma="Sicuro?">Conferma</a>' +
    '<a class="btn" id="bloccato" href="#p2">Bloccato</a>';
  const { page, fine } = await banco(html);
  await page.evaluate(() => document.getElementById("bloccato").addEventListener("click", (e) => e.preventDefault()));
  for (const id of ["spento", "attesa", "bloccato", "conferma"]) {
    await page.locator(`#${id}`).click({ force: true });
    assert.deepEqual(await aperte(page), ["p1"], id);
  }
  await page.waitForTimeout(550);
  await page.locator("#conferma").click();
  assert.deepEqual(await aperte(page), ["p2"], "secondo clic sulla conferma");
  await fine();
});
