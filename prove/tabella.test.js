// Tabella di cifre: allineamento e cifre intere, scorrimento dentro il riquadro, prima colonna ferma, ombre, titolo fermo, tastiera, testi lunghi, vuoto, colori forzati.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RADICE, avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/tabella.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const n = (v) => `<td class="n">${v}</td>`;
const NIENTE = '<span aria-hidden="true">–</span><span class="sr">Nessun dato</span>';
const tabella = (id, colonne, righe, piede = "") => `<div class="card" id="${id}"><div class="tab-w" role="region" aria-labelledby="${id}-t" tabindex="0"><table class="tab">
  <caption id="${id}-t">Entrate per trimestre</caption><thead><tr>${colonne.map((c, i) => `<th scope="col"${i ? ' class="n"' : ""}>${c}</th>`).join("")}</tr></thead>
  <tbody>${righe.map(([nome, ...v]) => `<tr><th scope="row">${nome}</th>${v.map(n).join("")}</tr>`).join("")}</tbody>${piede}</table></div></div>`;
// spazi normali di proposito: la cifra deve restare intera per la regola, non per i caratteri
const LARGA = tabella("larga", ["Voce", "Primo", "Secondo", "Terzo", "Ultimo trimestre"],
  [["Quote", "1 284 567,89 €", "−1 150,00 €", "640,00 €", NIENTE], ["Altro", "1,00 €", "2,00 €", "3,00 €", NIENTE]],
  `<tfoot><tr><th scope="row">Totale</th>${n("9 999,00 €").repeat(4)}</tr></tfoot>`);
const STRETTA = tabella("stretta", ["Voce", "Importo"], [["Affitto", "1,00 €"], ["Altro", "2,00 €"]]);

// la libreria non ha script per la tabella: ciò che si inserisce dopo il caricamento deve funzionare da sé
async function banco(opzioni = misure(360), html = LARGA + STRETTA) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, html);
  return r;
}
const stile = (page, selettore, ...nomi) => page.locator(selettore).first().evaluate((e, nomi) => nomi.map((p) => getComputedStyle(e)[p]), nomi);
const scorri = (page, id, x) => page.locator(`#${id} .tab-w`).evaluate((e, x) => { e.scrollLeft = x; return [e.scrollLeft, e.scrollWidth - e.clientWidth]; }, x);
const pagina = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth));

// il colore di alcuni punti di una fotografia dell'elemento; x e y negativi contano dal fondo
async function punti(page, selettore, lista) {
  const foto = (await page.locator(selettore).screenshot()).toString("base64");
  return page.evaluate(async ([foto, lista]) => {
    const im = await createImageBitmap(await (await fetch("data:image/png;base64," + foto)).blob());
    const c = new OffscreenCanvas(im.width, im.height).getContext("2d");
    c.drawImage(im, 0, 0);
    return lista.map(([x, y]) => [...c.getImageData(x < 0 ? im.width + x : x, y < 0 ? im.height + y : y, 1, 1).data].slice(0, 3));
  }, [foto, lista]);
}
// i due posti delle ombre, nel margine sopra il testo della prima riga: a destra della colonna ferma e al bordo destro
async function ombre(page, id) {
  const [x, y] = await page.locator(`#${id} tbody th`).first().evaluate((th) => {
    const q = th.closest(".tab-w").getBoundingClientRect(), r = th.getBoundingClientRect();
    return [Math.round(r.right - q.left), Math.round(r.top - q.top) + 5];
  });
  return (await punti(page, `#${id} .tab-w`, [[x + 1, y], [-2, y]])).map((p) => p[0] < 245);
}
// dove stanno, dal bordo del riquadro, le celle di un selettore
const posti = (page, id, selettore) => page.locator(`#${id} ${selettore}`).evaluateAll((l) => l.map((c) => Math.round(c.getBoundingClientRect().left - c.closest(".tab-w").getBoundingClientRect().left)));
// una cella vista dalla pagina, senza il suo orlo: se è la stessa prima e dopo lo scorrimento, niente le passa sopra né si legge attraverso
async function uguali(page, id, x, celle = "thead th:first-child, tbody th, tfoot th") {
  const foto = async () => Promise.all((await page.locator(`#${id}`).locator(celle).all()).map(async (c) => {
    const r = await c.boundingBox();
    // 4 dal bordo sinistro: lì passa l'angolo tondo della scheda, che non è della cella
    return page.screenshot({ clip: { x: Math.ceil(r.x) + 4, y: Math.ceil(r.y), width: Math.floor(r.width) - 5, height: Math.floor(r.height) - 1 } });
  }));
  await scorri(page, id, 0);
  const prima = await foto();
  await scorri(page, id, x);
  const dopo = await foto();
  // qualche grado di differenza è lo sfumato dell'angolo tondo della scheda; una cifra o un comando sopra fanno molto di più
  return page.evaluate(async (coppie) => {
    const punti = async (s) => {
      const im = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob());
      const c = new OffscreenCanvas(im.width, im.height).getContext("2d");
      c.drawImage(im, 0, 0);
      return c.getImageData(0, 0, im.width, im.height).data;
    };
    return Promise.all(coppie.map(async ([a, b]) => {
      const [p, q] = [await punti(a), await punti(b)];
      return p.every((v, i) => Math.abs(v - q[i]) <= 16);
    }));
  }, prima.map((f, i) => [f.toString("base64"), dopo[i].toString("base64")]));
}
// il browser senza animazioni legate allo scorrimento (Firefox): la condizione di @supports diventa falsa
async function senzaScorrimento(opzioni) {
  const contesto = await amb.browser.newContext(opzioni);
  const page = await contesto.newPage();
  await page.route("**/pindot.css", (r) => r.fulfill({ contentType: "text/css", body: fs.readFileSync(path.join(RADICE, "pindot/pindot.css"), "utf8").replaceAll("(animation-timeline:scroll())", "(animation-timeline:nessuna())") }));
  await page.goto(amb.url(PAGINA));
  await page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, LARGA + STRETTA);
  await page.evaluate(() => document.fonts.ready);
  return { page, contesto };
}

test("cifre a destra, tabellari e intere; il titolo di riga è normale, quello di colonna grigio, il totale in 500 sotto una riga scura", async () => {
  const { page, contesto } = await banco();
  const celle = await page.locator("#larga td.n").evaluateAll((l) => l.map((td) => {
    const r = document.createRange();
    r.selectNodeContents(td);
    const s = getComputedStyle(td);
    return [s.textAlign, s.fontVariantNumeric, new Set([...r.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top))).size];
  }));
  for (const c of celle) assert.deepEqual(c, ["right", "tabular-nums", 1]);
  assert.deepEqual(await stile(page, "#larga thead th.n", "textAlign"), ["right"]);
  assert.deepEqual(await stile(page, "#larga thead th", "fontSize", "color", "fontWeight"), ["16px", "rgb(69, 68, 63)", "400"]);
  assert.deepEqual(await stile(page, "#larga tbody th", "fontWeight", "textAlign", "color"), ["400", "left", "rgb(28, 27, 25)"]);
  assert.deepEqual(await stile(page, "#larga tbody td", "borderTopWidth", "borderTopColor"), ["1px", "rgb(222, 218, 208)"]);
  for (const cella of ["th", "td"]) assert.deepEqual(await stile(page, `#larga tfoot ${cella}`, "fontWeight", "borderTopColor"), ["500", "rgb(28, 27, 25)"]);
  await contesto.close();
});

test("più larga del telefono: scorre il riquadro e mai la pagina, nemmeno col testo nascosto di una casella vuota in fondo", async () => {
  for (const larghezza of [360, 390, 1440]) {
    const { page, contesto } = await banco(misure(larghezza));
    const [x, resto] = await scorri(page, "larga", 9999);
    if (larghezza < 760) assert.ok(resto > 100 && x === resto, `${larghezza}: ${x} di ${resto}`);
    await scorri(page, "larga", 0);
    assert.equal(await pagina(page), larghezza);
    assert.deepEqual(await stile(page, "#larga .tab-w", "overscrollBehaviorX"), ["contain"]);
    await contesto.close();
  }
});

test("l'ombra sta solo dalla parte dove c'è altro: al bordo destro, accanto alla colonna ferma, mai se la tabella ci sta", async () => {
  const { page, contesto } = await banco();
  assert.deepEqual(await ombre(page, "larga"), [false, true], "inizio");
  await scorri(page, "larga", 80);
  assert.deepEqual(await ombre(page, "larga"), [true, true], "in mezzo");
  assert.ok((await punti(page, "#larga .tab-w", [[1, 20]]))[0][0] > 250, "accanto al titolo");
  await scorri(page, "larga", 9999);
  assert.deepEqual(await ombre(page, "larga"), [true, false], "fine");
  assert.deepEqual(await ombre(page, "stretta"), [false, false], "ci sta");
  assert.deepEqual(await scorri(page, "stretta", 50), [0, 0]);
  await contesto.close();
});

test("scorrendo, la prima colonna resta ferma (testa, righe e «Totale»), col suo fondo, e accanto resta una cifra intera", async () => {
  for (const larghezza of [320, 360, 390]) {
    for (const grande of [false, true]) {
      const { page, contesto } = await banco(misure(larghezza));
      await page.evaluate((g) => document.documentElement.classList.toggle("grande", g), grande);
      const prima = await posti(page, "larga", "tr>:first-child");
      await scorri(page, "larga", 9999);
      assert.deepEqual(await posti(page, "larga", "tr>:first-child"), prima.map(() => 0), `${larghezza} ${grande}`);
      assert.ok((await posti(page, "larga", "tr>:nth-child(2)")).every((x) => x < 0), "le altre scorrono");
      const [posto, cifra] = await page.locator("#larga .tab-w").evaluate((w) => [w.clientWidth - w.querySelector("tbody th").offsetWidth, w.querySelector("tbody td:last-child").offsetWidth]);
      assert.ok(posto >= cifra, `${larghezza} ${grande}: ${posto} per ${cifra}`);
      assert.deepEqual(await uguali(page, "larga", 80), Array(4).fill(true), `${larghezza} ${grande}: fondo`);
      await contesto.close();
    }
  }
});

test("nella colonna ferma niente passa sopra i nomi: né cifre, né interruttori, né pulsanti spenti, anche in colori forzati", async () => {
  const cifre = n("1.800,00 €").repeat(4);
  const riga = (comando) => `<tr><th scope="row">Rossi Mario</th><td>${comando}</td>${cifre}</tr>`;
  const comandi = `<div class="card" id="c"><div class="tab-w" role="region" aria-label="Quote" tabindex="0"><table class="tab"><thead><tr><th scope="col">Nome</th><th scope="col">Fatta</th>${'<th scope="col" class="n">Uno</th>'.repeat(4)}</tr></thead>
    <tbody>${riga('<input type="checkbox" class="sw" aria-label="Pagata">')}${riga('<button type="button" class="btn" disabled>Fatta</button>')}</tbody></table></div></div>`;
  for (const opzioni of [misure(360), misure(360, { forcedColors: "active" })]) {
    const { page, contesto } = await banco(opzioni, comandi);
    for (const x of [50, 120]) assert.deepEqual(await uguali(page, "c", x), Array(3).fill(true), `${opzioni.forcedColors} ${x}`);
    await contesto.close();
  }
});

test("le parole normali del nome restano intere anche dove la scheda è stretta: in fila a 240, a 320 e in una sezione col testo grande", async () => {
  const testa = `<th scope="col">Voce</th>${[2025, 2026, 2027].map((a) => `<th scope="col" class="n">${a}</th>`).join("")}`;
  const t = `<div class="card" id="p"><div class="tab-w" role="region" aria-label="Spese" tabindex="0"><table class="tab"><thead><tr>${testa}</tr></thead>
    <tbody>${["Manutenzione", "Amministrazione", "Cancelleria", "Assicurazione"].map((v) => `<tr><th scope="row">${v}</th>${n("12") + n("3") + n("4")}</tr>`).join("")}</tbody></table></div></div>`;
  for (const [larghezza, grande, html] of [[1440, false, `<div style="display:flex">${t}</div>`], [320, true, t], [360, true, `<div class="sezione"><div class="sezione-c">${t}</div></div>`]]) {
    const { page, contesto } = await banco(misure(larghezza), html);
    await page.evaluate((g) => document.documentElement.classList.toggle("grande", g), grande);
    const spezzate = await page.locator("#p tbody th").evaluateAll((l) => l.filter((th) => {
      const r = document.createRange();
      r.selectNodeContents(th);
      return r.getClientRects().length > 1;
    }).map((th) => th.textContent));
    assert.deepEqual(spezzate, [], `${larghezza}`);
    await contesto.close();
  }
});

test("da tastiera un collegamento in una cella non finisce sotto la colonna ferma, e uno nel nome non fa saltare la tabella", async () => {
  const k = `<div class="card" id="k"><div class="tab-w" role="region" aria-label="Spese" tabindex="0"><table class="tab"><thead><tr><th scope="col">Voce</th>${'<th scope="col" class="n">Anno</th>'.repeat(3)}</tr></thead>
    <tbody><tr><th scope="row"><a href="#n">Manutenzione</a></th>${n('<a href="#c">1 800,00 €</a>').repeat(3)}</tr>
    <tr><td colspan="4"><div class="empty"><button type="button" class="btn">Aggiungi</button></div></td></tr></tbody></table></div></div>`;
  const { page, contesto } = await banco(misure(360, { hasTouch: false, isMobile: false }), k);
  await page.locator("#k td:last-child a").focus();
  for (const colonna of [3, 2]) {
    await page.keyboard.press("Shift+Tab");
    const [da, ferma] = await page.evaluate(() => {
      const a = document.activeElement;
      return [a.getBoundingClientRect().left, a.closest("tr").firstElementChild.getBoundingClientRect().right];
    });
    assert.ok(da - 5 >= ferma, `colonna ${colonna}: ${da} sotto ${ferma}`); // 5: l'anello
  }
  for (const dentro of ["#k th a", "#k .empty button"]) {
    const [prima] = await scorri(page, "k", 9999);
    await page.locator(dentro).focus();
    assert.equal(await page.locator("#k .tab-w").evaluate((w) => w.scrollLeft), prima, dentro);
  }
  await contesto.close();
});

test("in un riquadro a comparsa: le parole restano intere e, scorrendo, il piede sta sopra la colonna ferma", async () => {
  const righe = Array.from({ length: 20 }, (_, i) => [`Affitto della sala ${i}`, ...Array(4).fill("12 000,00 €")]);
  for (const larghezza of [320, 390, 1440]) {
    const { page, contesto } = await banco(misure(larghezza), `<div class="riquadro" id="r" popover role="dialog" aria-label="Spese">${tabella("t", ["Voce", "A", "B", "C", "D"], righe)}<div class="riquadro-foot"><button type="button" class="btn">Chiudi</button></div></div>`);
    await page.evaluate(() => document.getElementById("r").showPopover());
    await page.waitForTimeout(300);
    const [largo, sopra] = await page.evaluate(() => {
      const nome = document.querySelector("#t tbody th"), r = document.createRange();
      r.setStart(nome.firstChild, 0);
      r.setEnd(nome.firstChild, "Affitto".length);
      const piede = document.querySelector(".riquadro-foot"), p = piede.getBoundingClientRect(), sopra = new Set();
      for (let y = 0; y <= 100; y += 20) {
        document.getElementById("r").scrollTop = y;
        sopra.add(document.elementFromPoint(p.left + 30, p.top + p.height / 2) === piede);
      }
      return [r.getClientRects().length, [...sopra]];
    });
    assert.equal(largo, 1, `${larghezza}: «Affitto» spezzato`);
    assert.deepEqual(sopra, [true], `${larghezza}: la tabella copre il piede`);
    await contesto.close();
  }
});

test("in stampa la tabella non taglia le colonne nel suo riquadro che scorre", async () => {
  const { page, contesto } = await banco();
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(await stile(page, "#larga .tab-w", "overflowX"), ["visible"]);
  assert.deepEqual(await stile(page, "#larga", "overflowX", "overflowY"), ["visible", "visible"]);
  await contesto.close();
});

test("un nome lunghissimo lascia posto alle cifre: 112 px a 320 di telefono, 128 a 360", async () => {
  for (const [larghezza, minimo] of [[320, 112], [360, 128]]) {
    const { page, contesto } = await banco(misure(larghezza), tabella("t", ["Voce", "A", "B", "C"], [["Precipitevolissimevolmenteprecipitevolissimevolmente", "1,00 €", "2,00 €", "3,00 €"]]));
    const posto = await page.locator("#t .tab-w").evaluate((w) => w.clientWidth - w.querySelector("tbody th").offsetWidth);
    assert.ok(posto >= minimo, `${larghezza}: ${posto}`);
    await contesto.close();
  }
});

test("l'anello del fuoco è intero, 3 px in alto, anche con la tabella in cima a una finestra, dentro una sezione o in un modulo", async () => {
  const t = tabella("d", ["Voce", "Uno"], [["Quote", "1"]]);
  const casi = [`<dialog class="foglio"><div class="sh-body">${t}</div></dialog>`,
    `<div class="sezione"><div class="sezione-c">${t}</div></div>`,
    t.replace('<div class="tab-w"', '<form><div class="tab-w"').replace("</table></div>", "</table></div></form>")];
  for (const larghezza of [360, 900]) {
    for (const [i, html] of casi.entries()) {
      const { page, contesto } = await banco(misure(larghezza, { hasTouch: false, isMobile: false }), html);
      await page.evaluate(() => document.querySelector("dialog")?.showModal());
      await page.waitForTimeout(600);
      await page.keyboard.press("Tab");
      await page.locator("#d .tab-w").focus();
      const r = await page.locator("#d").boundingBox();
      const foto = (await page.screenshot({ clip: { x: r.x + r.width / 2, y: r.y - 6, width: 1, height: 6 } })).toString("base64");
      const scuri = await page.evaluate(async (foto) => {
        const im = await createImageBitmap(await (await fetch("data:image/png;base64," + foto)).blob());
        const c = new OffscreenCanvas(im.width, im.height).getContext("2d");
        c.drawImage(im, 0, 0);
        return [...c.getImageData(0, 0, 1, 6).data].filter((v, i) => i % 4 === 0 && v < 130).length;
      }, foto);
      assert.equal(scuri, 3, `${larghezza}, caso ${i}`);
      await contesto.close();
    }
  }
});

test("a 195 px (zoom al 200%) non resta ferma: scorre tutto, senza orlo né fondo", async () => {
  const { page, contesto } = await banco(misure(195));
  await scorri(page, "larga", 9999);
  assert.ok((await posti(page, "larga", "tr>:first-child")).every((x) => x < -100));
  assert.equal(await page.locator("#larga tbody th").first().evaluate((th) => getComputedStyle(th, "::after").width), "0px");
  await scorri(page, "larga", 60); // senza fondo la colonna lascia vedere l'ombra del riquadro
  const y = await page.locator("#larga tbody th").first().evaluate((th) => Math.round(th.getBoundingClientRect().top - th.closest(".tab-w").getBoundingClientRect().top) + 5);
  assert.ok((await punti(page, "#larga .tab-w", [[1, y]]))[0][0] < 245);
  await contesto.close();
});

test("testa a due righe: sta ferma la colonna dei nomi, non la prima cella della seconda riga", async () => {
  const n = "<th scope=\"col\" class=\"n\">Entrate</th>".repeat(4);
  const { page, contesto } = await banco(misure(360), `<div class="card" id="d"><div class="tab-w" tabindex="0" role="region" aria-label="Due righe"><table class="tab">
    <thead><tr><th scope="col" rowspan="2">Voce</th><th colspan="4" class="n">2026</th></tr><tr>${n}</tr></thead>
    <tbody><tr><th scope="row">Quote</th>${'<td class="n">1 800,00 €</td>'.repeat(4)}</tr></tbody></table></div></div>`);
  await scorri(page, "d", 9999);
  assert.deepEqual(await posti(page, "d", "th[rowspan], tbody th"), [0, 0]);
  assert.ok((await posti(page, "d", "thead tr:nth-child(2)>:first-child"))[0] < 0);
  // una cella con colspan scorre: ferma, coprirebbe le cifre che le stanno accanto
  await page.locator("#d thead").evaluate((t) => { t.innerHTML = '<tr><th scope="col" colspan="2">Entrate dell’anno</th><th colspan="3">Uscite</th></tr>'; });
  await page.locator("#d table").evaluate((t) => t.insertAdjacentHTML("beforeend", '<tfoot><tr><th scope="row" colspan="2">Totale</th><td class="n">1 800,00 €</td><td></td><td></td></tr></tfoot>'));
  await scorri(page, "d", 9999);
  for (const x of await posti(page, "d", "th[colspan]:first-child")) assert.ok(x < 0, `${x}`);
  await contesto.close();
});

test("il titolo va a capo nella parte visibile e resta fermo mentre le colonne scorrono", async () => {
  const { page, contesto } = await banco();
  await page.locator("#larga caption").evaluate((c) => { c.textContent = "Contributi straordinari per la ristrutturazione della sede, anno per anno"; });
  for (const x of [0, 9999]) {
    await scorri(page, "larga", x);
    const [sinistra, largo, visibile] = await page.locator("#larga .tab-w").evaluate((w) => {
      const c = w.querySelector("caption").getBoundingClientRect();
      return [c.left - w.getBoundingClientRect().left, c.width, w.clientWidth];
    });
    assert.ok(Math.abs(sinistra) < 1 && Math.abs(largo - visibile) < 1, `${x}: ${sinistra} ${largo} su ${visibile}`);
  }
  await contesto.close();
});

test("tastiera: Tab arriva al riquadro, l'anello sta attorno alla scheda e si vede sui quattro lati anche a tabella scorsa, le frecce scorrono", async () => {
  const { page, contesto } = await banco(misure(360, { hasTouch: false, isMobile: false }), LARGA); // sola: una scheda attaccata sotto coprirebbe il filetto
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.closest(".card").id), "larga");
  assert.deepEqual(await stile(page, "#larga", "outlineStyle", "outlineWidth", "outlineOffset"), ["solid", "3px", "1px"]);
  assert.deepEqual(await stile(page, "#larga .tab-w", "outlineStyle"), ["none"]);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector("#larga .tab-w").scrollLeft > 0);
  await scorri(page, "larga", 9999);
  const r = await page.locator("#larga").evaluate((e) => e.getBoundingClientRect().toJSON());
  const foto = (await page.screenshot({ clip: { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 16 } })).toString("base64");
  const lati = await page.evaluate(async (foto) => {
    const im = await createImageBitmap(await (await fetch("data:image/png;base64," + foto)).blob());
    const c = new OffscreenCanvas(im.width, im.height).getContext("2d");
    c.drawImage(im, 0, 0);
    // il filetto sta fra 1 e 4 px fuori dalla scheda, che nella foto ne ha 8 attorno: il punto più scuro degli 8 di ogni lato
    const X = im.width / 2 | 0, Y = im.height / 2 | 0;
    return [[X, 0, 1, 8], [0, Y, 8, 1], [im.width - 8, Y, 8, 1], [X, im.height - 8, 1, 8]].map((q) => Math.min(...[...c.getImageData(...q).data].filter((_, i) => i % 4 === 0)));
  }, foto);
  for (const [i, p] of lati.entries()) assert.ok(p < 130, `lato ${i}: ${p}`);
  await contesto.close();
});

test("dopo un tocco nessun anello", async () => {
  const { page, contesto } = await banco();
  await page.locator("#larga tbody th").first().tap();
  assert.deepEqual(await stile(page, "#larga .tab-w", "outlineStyle"), ["none"]);
  assert.deepEqual(await stile(page, "#larga", "outlineStyle"), ["none"]);
  await contesto.close();
});

test("testi lunghi: le parole restano intere, una senza spazi si divide e non allarga la prima colonna", async () => {
  const lunga = "Contributo straordinario del coordinamento interprovinciale delle associazioni di volontariato";
  const unica = "Precipitevolissimevolmenteprecipitevolissimevolmente";
  for (const larghezza of [320, 360, 1440]) {
    const { page, contesto } = await banco(misure(larghezza), tabella("t", ["Voce", "Previsto", "Versato", "Residuo", "Totale"],
      [[lunga, ...Array(4).fill("12 000,00 €")], [unica, ...Array(4).fill("40,00 €")]]));
    const [spezzate, colonna] = await page.locator("#t tbody th").first().evaluate((th) => {
      const testo = th.firstChild;
      const spezzate = [...testo.textContent.matchAll(/\S+/g)].filter((m) => {
        const r = document.createRange();
        r.setStart(testo, m.index);
        r.setEnd(testo, m.index + m[0].length);
        return r.getClientRects().length > 1;
      }).map((m) => m[0]);
      return [spezzate, th.offsetWidth];
    });
    assert.deepEqual(spezzate, [], `${larghezza}`);
    assert.ok(colonna >= 140 && colonna <= (larghezza < 760 ? 192 : 400), `${larghezza}: ${colonna}`);
    assert.equal(await pagina(page), larghezza);
    await contesto.close();
  }
});

test("una tabella che ci sta non scorre per colpa dei nomi: la larghezza minima c'è solo con nomi-lunghi", async () => {
  const righe = [["Gen", "312,00", "−334,00", "−22,00"], ["Marzo", "1 312,00", "−334,00", "978,00"]];
  const quattro = tabella("q", ["Mese", "Entrate", "Uscite", "Saldo"], righe);
  const lunghi = tabella("t", ["Voce", "A", "B", "C"], [["Uso del gas e luce per la sede", ...Array(3).fill("1 800,00 €")]]);
  for (const larghezza of [360, 390, 412]) {
    const { page, contesto } = await banco(misure(larghezza), quattro + lunghi + lunghi.replaceAll('id="t', 'id="nl').replace('labelledby="t', 'labelledby="nl').replace('class="tab"', 'class="tab nomi-lunghi"'));
    assert.deepEqual(await scorri(page, "q", 0), [0, 0], `${larghezza}`);
    const largo = (id) => page.locator(`#${id} tbody th`).evaluate((th) => th.offsetWidth);
    assert.ok((await largo("t")) < 144, `${await largo("t")}`);
    assert.ok((await largo("nl")) >= 144, `${await largo("nl")}`);
    await contesto.close();
  }
});

test("un titolo scritto per il solo lettore di schermo (caption sr) non lascia una fascia vuota", async () => {
  const { page, contesto } = await banco(misure(360), STRETTA.replace("<caption ", '<caption class="sr" '));
  const [posto, sopra] = await page.locator("#stretta .tab-w").evaluate((w) => [getComputedStyle(w.querySelector("caption")).position, w.querySelector("thead").getBoundingClientRect().top - w.getBoundingClientRect().top]);
  assert.equal(posto, "absolute");
  assert.ok(sopra < 1, `${sopra}`);
  assert.match(await page.locator("#stretta .tab-w").ariaSnapshot(), /caption/);
  await contesto.close();
});

test("vuota: il pezzo del vuoto senza la sua scheda, tutto in vista anche con le colonne più larghe del telefono", async () => {
  const cifra = '<th scope="col" class="n">1.284.567,00</th>';
  const { page, contesto } = await banco(misure(360), `<div class="card" id="v"><div class="tab-w" tabindex="0" role="region" aria-label="Vuota"><table class="tab"><thead><tr>${cifra.repeat(5)}</tr></thead>
    <tbody><tr><td colspan="5"><div class="empty"><p class="empty-t">Nessun movimento</p><p class="empty-s">Qui compaiono tutte le entrate e le uscite registrate nell’anno.</p></div></td></tr></tbody></table></div></div>`);
  assert.deepEqual(await stile(page, "#v .empty", "boxShadow", "borderTopLeftRadius"), ["none", "0px"]);
  await page.emulateMedia({ forcedColors: "active" }); // lì .empty riceve un bordo: dentro la scheda sarebbe una seconda cornice
  assert.deepEqual(await stile(page, "#v .empty", "borderTopWidth", "borderLeftWidth"), ["0px", "0px"]);
  await page.emulateMedia({ forcedColors: "none" });
  for (const x of [0, 9999]) {
    await scorri(page, "v", x);
    const [da, a, visibile] = await page.locator("#v .tab-w").evaluate((w) => {
      const r = w.querySelector(".empty").getBoundingClientRect(), q = w.getBoundingClientRect();
      return [r.left - q.left, r.right - q.left, w.clientWidth];
    });
    assert.ok(da > -1 && a < visibile + 1, `${x}: ${da}-${a} su ${visibile}`);
  }
  await contesto.close();
});

test("in una scheda che si stringe sul contenuto il riquadro non sparisce e non allarga la pagina", async () => {
  const { page, contesto } = await banco(misure(360), `<div style="display:flex;flex-direction:column;align-items:flex-start">${STRETTA}</div>`);
  const largo = await page.locator("#stretta").evaluate((e) => e.offsetWidth);
  assert.ok(largo >= 200 && largo <= 328, `${largo}`);
  assert.equal(await pagina(page), 360);
  await contesto.close();
});

// col dito la barra di scorrimento compare solo mentre si scorre: il segno deve stare nella pagina
test("colori forzati: una riga al bordo solo dalla parte dove c'è altro, anche col dito", async () => {
  const { page, contesto } = await banco(misure(360, { forcedColors: "active" }));
  assert.deepEqual(await ombre(page, "larga"), [false, true], "inizio");
  await scorri(page, "larga", 80);
  assert.deepEqual(await ombre(page, "larga"), [true, true], "in mezzo");
  await scorri(page, "larga", 9999);
  assert.deepEqual(await ombre(page, "larga"), [true, false], "fine");
  assert.deepEqual(await ombre(page, "stretta"), [false, false], "ci sta");
  await contesto.close();
});

test("colori forzati su fondo scuro: colori di sistema per barra e anello del fuoco, totale sotto una riga più spessa", async () => {
  const { page, contesto } = await banco(misure(1440, { forcedColors: "active", colorScheme: "dark" }));
  await page.keyboard.press("Tab");
  assert.deepEqual(await stile(page, "#larga .tab-w", "scrollbarWidth", "scrollbarColor"), ["auto", "auto"]);
  assert.deepEqual(await stile(page, "#larga", "outlineStyle", "outlineColor"), ["solid", "rgb(255, 255, 255)"]);
  assert.deepEqual(await stile(page, "#larga table", "forcedColorAdjust"), ["auto"]);
  assert.deepEqual(await stile(page, "#larga tfoot td", "borderTopWidth", "borderTopStyle"), ["2px", "solid"]);
  assert.deepEqual(await stile(page, "#larga tbody td", "borderTopWidth", "borderTopStyle", "color"), ["1px", "solid", "rgb(255, 255, 255)"]);
  await contesto.close();
});

test("dove non ci sono le animazioni di scorrimento (Firefox): nessun segno falso, l'ombra accanto al titolo e una dissolvenza su ciò che passa sotto", async () => {
  for (const opzioni of [misure(360), misure(360, { forcedColors: "active" })]) {
    const { page, contesto } = await senzaScorrimento(opzioni);
    // a sinistra accanto al titolo: c'è il segno solo a tabella scorsa
    const titolo = async () => (await punti(page, "#larga .tab-w", [[1, 20]]))[0][0] < 245;
    assert.deepEqual(await ombre(page, "larga"), [false, true], "inizio");
    assert.equal(await titolo(), false);
    assert.deepEqual(await ombre(page, "stretta"), [false, false], "ci sta");
    await scorri(page, "larga", 9999);
    assert.equal(await titolo(), true);
    const [animazione, fondo, largo] = await page.locator("#larga tbody th").first().evaluate((th) => {
      const s = getComputedStyle(th, "::after");
      return [s.animationName, s.backgroundImage, parseFloat(s.width)];
    });
    assert.equal(animazione, "none");
    assert.ok(fondo.includes("gradient") && largo > 0 && largo <= 12, `${fondo} ${largo}`); // non più del margine della cella accanto
    await contesto.close();
  }
});

test("senza script scorre, ha le ombre e si scorre da tastiera", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(360, { javaScriptEnabled: false }));
  const riquadro = page.getByRole("region", { name: "Entrate per trimestre" });
  const [resto, sfondo] = await riquadro.evaluate((e) => [e.scrollWidth - e.clientWidth, getComputedStyle(e).backgroundImage]);
  assert.ok(resto > 100 && sfondo.includes("gradient"));
  await riquadro.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  assert.ok(await riquadro.evaluate((e) => e.scrollLeft) > 0);
  assert.equal(await pagina(page), 360);
  await contesto.close();
});

test("il campionario: ci stanno la tabella col totale e quella di una riga, scorre quella larga; ogni casella vuota si legge", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(360));
  const resto = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".tab-w")].map((w) => [w.querySelector("caption").textContent, w.scrollWidth - w.clientWidth])));
  for (const titolo of ["Spese dell’anno", "Saldo per mese", "Iscritti", "Uscite di marzo"]) assert.equal(resto[titolo], 0, titolo);
  assert.ok(resto["Entrate per trimestre"] > 100 && resto.Patrimonio > 0);
  const mute = await page.locator(".tab td.n").evaluateAll((l) => l.filter((td) => !td.textContent.trim() || (td.textContent.includes("–") && !td.querySelector(".sr"))).length);
  assert.equal(mute, 0);
  assert.match(await page.locator(".tab-w").first().ariaSnapshot(), /rowheader "Affitto della sala"/);
  await contesto.close();
});

test("senza thead niente filo sopra la prima riga; sotto un titolo in vista resta", async () => {
  const righe = `<tr><th scope="row">Iscritti</th>${n("1")}</tr><tr><th scope="row">Ritrovi</th>${n("2")}</tr>`;
  const card = (id, prima) => `<div class="card"><div class="tab-w"><table class="tab" id="${id}">${prima}<tbody>${righe}</tbody><tbody>${righe}</tbody></table></div></div>`;
  const { page, contesto } = await banco(misure(1440), card("nuda", "") + card("sr", '<caption class="sr">Dati</caption>') + card("titolo", "<caption>Dati</caption>")
    + card("testa", '<thead><tr><th scope="col">Voce</th><th scope="col">Numero</th></tr></thead>'));
  const fili = (id) => page.locator(`#${id} tbody tr`).evaluateAll((l) => l.map((tr) => [...new Set([...tr.children].map((c) => getComputedStyle(c).borderTopWidth))].join()));
  for (const id of ["nuda", "sr"]) assert.deepEqual(await fili(id), ["0px", "1px", "1px", "1px"], id);
  for (const id of ["titolo", "testa"]) assert.deepEqual(await fili(id), ["1px", "1px", "1px", "1px"], id);
  await contesto.close();
});
