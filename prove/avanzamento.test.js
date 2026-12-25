// Avanzamento: la barra di progress (misure, colori e contrasti), stati, comando ed errore accanto, testi lunghi,
// durata sconosciuta, movimento ridotto, colori forzati, senza script, elementi nati dopo, annuncio della fine.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/avanzamento.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const av = (id, { nome = "Esportazione", stato = "12 di 40", valore = 12, max = 40, dopo = "", classe = "" } = {}) =>
  `<div class="avanzamento ${classe}" id="b-${id}"><div class="avanzamento-t"><label for="${id}">${nome}</label>${stato ? `<span>${stato}</span>` : ""}</div>
   <progress id="${id}" ${valore === null ? "" : `max="${max}" value="${valore}"`}></progress>${dopo}</div>`;
const annulla = '<button type="button" class="btn">Annulla</button>';
const errore = '<p class="err"><span class="sr">Errore: </span>Connessione persa.</p><button type="button" class="btn">Riprova</button>';
const banco = async (opzioni, html) => {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((html) => { document.querySelector("main").innerHTML = `<div class="modulo"><div class="card">${html}</div></div>`; }, html);
  return r;
};
const stile = (page, sel, ...p) => page.locator(sel).evaluate((e, p) => p.map((n) => getComputedStyle(e)[n]), p);
const scatola = (page, sel) => page.locator(sel).boundingBox();
// i colori veri sullo schermo, a x (0-1) della barra, nel mezzo della sua altezza
async function pixel(page, sel, ...xs) {
  const r = await scatola(page, sel);
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(async ([png, punti]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
    c.drawImage(img, 0, 0);
    return punti.map(([x, y]) => [...c.getImageData(x, y, 1, 1).data].slice(0, 3));
  }, [png, xs.map((x) => [Math.round(r.x + r.width * x), Math.round(r.y + r.height / 2)])]);
}
const luce = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrasto = (a, b) => (Math.max(luce(a), luce(b)) + 0.05) / (Math.min(luce(a), luce(b)) + 0.05);

test("barra di 8 px a pillola, larga quanto il blocco; zero, a metà, finito", async () => {
  const { page, contesto } = await banco(misure(390), av("z", { valore: 0 }) + av("m", { valore: 20 }) + av("f", { valore: 40 }));
  const [blocco, barra] = [await scatola(page, "#b-m"), await scatola(page, "#m")];
  assert.deepEqual([barra.height, barra.width], [8, blocco.width - 32]);
  assert.deepEqual(await stile(page, "#m", "borderTopLeftRadius", "overflow", "appearance"), ["999px", "hidden", "none"]);
  const fondo = [236, 233, 225], pieno = [28, 27, 25];
  assert.deepEqual(await pixel(page, "#z", 0.03, 0.5), [fondo, fondo]);
  assert.deepEqual(await pixel(page, "#m", 0.45, 0.55), [pieno, fondo]);
  assert.deepEqual(await pixel(page, "#f", 0.03, 0.97), [pieno, pieno]);
  await contesto.close();
});

test("il pieno si stacca dal fondo almeno 3:1: inchiostro, ogni tinta, errore", async () => {
  const tinte = ["", "rosa", "arancio", "giallo", "verde", "acqua", "azzurro", "viola"];
  const html = tinte.map((t, i) => av(`t${i}`, { valore: 20, classe: t && `tinta-${t}` })).join("") + av("e", { valore: 20, classe: "tinta-verde", dopo: errore });
  const { page, contesto } = await banco(misure(1440), html);
  const visti = [];
  for (const id of [...tinte.map((_, i) => `t${i}`), "e"]) {
    const [pieno, fondo] = await pixel(page, `#${id}`, 0.25, 0.75);
    assert.ok(contrasto(pieno, fondo) >= 3, `${id}: ${contrasto(pieno, fondo).toFixed(2)}`);
    visti.push(pieno.join());
  }
  assert.equal(new Set(visti).size, visti.length, "ogni tinta ha il suo pieno");
  assert.equal(visti.at(-1), "179,38,30", "con l'errore il pieno è rosso, anche con una tinta");
  await contesto.close();
});

test("«Annulla» sta accanto alla barra; con l'errore la barra è intera e sotto stanno riga e «Riprova»; una riga vuota non conta", async () => {
  for (const w of [360, 1440]) {
    const { page, contesto } = await banco(misure(w), av("a", { dopo: annulla }) + av("e", { dopo: errore }) + av("v", { dopo: '<p class="err"></p>' }));
    const [barra, btn, blocco] = await Promise.all(["#a", "#b-a .btn", "#b-a"].map((s) => scatola(page, s)));
    assert.ok(btn.x >= barra.x + barra.width + 11 && Math.abs(btn.y + btn.height / 2 - barra.y - 4) <= 1, `${w}: ${JSON.stringify([barra, btn])}`);
    assert.ok(btn.x + btn.width <= blocco.x + blocco.width - 16);
    assert.ok(btn.height >= (w < 760 ? 44 : 36));
    const [intera, riga, riprova, errato] = await Promise.all(["#e", "#b-e .err", "#b-e .btn", "#b-e"].map((s) => scatola(page, s)));
    assert.equal(intera.width, errato.width - (w < 520 ? 32 : 40), `${w}`);
    assert.ok(riga.y >= intera.y + 8 && riprova.y >= intera.y + 8 && riprova.x >= riga.x + riga.width, `${w}: ${JSON.stringify([riga, riprova])}`);
    assert.equal((await scatola(page, "#v")).width, intera.width);
    assert.deepEqual(await pixel(page, "#v", 0.1), [[28, 27, 25]], "la riga vuota non fa errore");
    await contesto.close();
  }
});

test("fra un lavoro e l'altro c'è il filo; con un errore di più righe «Riprova» resta accanto al testo", async () => {
  const lungo = '<p class="err">Il file alla riga 1.284 non si legge: la colonna della data è vuota o scritta in un formato diverso dagli altri.</p><button type="button" class="btn">Riprova</button>';
  const { page, contesto } = await banco(misure(390), av("a") + av("e", { dopo: lungo }));
  assert.deepEqual(await Promise.all(["#b-a", "#b-e"].map(async (s) => (await stile(page, s, "borderTopWidth"))[0])), ["0px", "1px"]);
  const [riga, riprova] = await Promise.all(["#b-e .err", "#b-e .btn"].map((s) => scatola(page, s)));
  assert.ok(riga.height > 40 && riprova.x >= riga.x + riga.width && riprova.y < riga.y + riga.height, JSON.stringify([riga, riprova]));
  assert.deepEqual(await stile(page, "#b-e .err", "marginTop", "marginBottom"), ["0px", "0px"]);
  await contesto.close();
});

test("card > form: ogni lavoro è una riga come nella card", async () => {
  for (const [w, margine] of [[390, "16px"], [1440, "20px"]]) {
    const { page, contesto } = await banco(misure(w), `<form><input type="hidden" name="k">${av("a")}${av("b")}<div class="drow" id="d"><span class="drow-t">Testo</span></div></form>`);
    assert.deepEqual(await stile(page, "#b-a", "paddingLeft", "paddingTop", "borderTopWidth"), [margine, "16px", "0px"], `${w}`);
    assert.deepEqual(await stile(page, "#b-b", "paddingLeft", "borderTopWidth"), [margine, "1px"], `${w}`);
    assert.equal((await stile(page, "#d", "borderTopWidth"))[0], "1px");
    await contesto.close();
  }
});

test("card: niente filo sopra il primo lavoro che si vede; uno nascosto in mezzo non lo toglie", async () => {
  const nascosto = (id) => av(id).replace("<div", "<div hidden");
  const riga = (id) => `<div class="drow" id="${id}"><span class="drow-t">Testo</span></div>`;
  const { page, contesto } = await banco(misure(390), `${nascosto("h")}${riga("r1")}</div><div class="card">${nascosto("i")}${av("a")}</div>
    <div class="card"><form data-errori><div class="err blocco"></div>${av("b")}</form></div><div class="card">${riga("x")}${nascosto("j")}${riga("r2")}`);
  const fili = async (...s) => Promise.all(s.map(async (x) => (await stile(page, x, "borderTopWidth"))[0]));
  assert.deepEqual(await fili("#r1", "#b-a", "#b-b"), ["0px", "0px", "0px"]);
  assert.deepEqual(await fili("#r2"), ["1px"]);
  await contesto.close();
});

test("durata sconosciuta che fallisce: la barra si ferma, rossa e piena, anche con movimento ridotto", async () => {
  for (const ridotto of ["no-preference", "reduce"]) {
    const { page, contesto } = await banco(misure(390, { reducedMotion: ridotto }), av("i", { stato: "", valore: null, dopo: errore }));
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0, ridotto);
    const colori = await pixel(page, "#i", 0.05, 0.2, 0.21, 0.22, 0.5, 0.95);
    assert.deepEqual(colori, colori.map(() => [179, 38, 30]), ridotto);
    await contesto.close();
  }
});

test("testi lunghissimi e numeri enormi: niente esce e la pagina non scorre di lato", async () => {
  const lungo = "Precipitevolissimevolmente".repeat(4);
  const html = av("p", { nome: lungo, stato: lungo }) + av("n", { stato: "1.284.567.890 di 2.000.000.000", valore: 1284567890, max: 2000000000, dopo: annulla }) +
    av("e", { nome: "A", stato: "", dopo: `<p class="err">${lungo}</p><button type="button" class="btn">Riprova</button>` });
  for (const grande of [false, true]) {
    const { page, contesto } = await banco(misure(360), html);
    if (grande) await page.evaluate(() => document.documentElement.classList.add("grande"));
    const male = await page.evaluate(() => [...document.querySelectorAll(".avanzamento, .avanzamento *:not(.sr)")].filter((e) => {
      const r = e.getBoundingClientRect(), b = e.closest(".avanzamento").getBoundingClientRect();
      return r.width && (r.right > b.right + 0.5 || e.tagName !== "PROGRESS" && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline");
    }).map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(male, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
    await contesto.close();
  }
});

test("durata sconosciuta: un tratto che scorre; con il valore si ferma e torna il pieno, anche nata dopo", async () => {
  const { page, contesto } = await banco(misure(390), av("i", { stato: "In corso", valore: null }));
  const anim = () => page.evaluate(() => document.getAnimations().map((a) => [a.animationName, a.effect.getTiming().duration, a.effect.getTiming().iterations]));
  assert.deepEqual(await anim(), [["avanzamento-corre", 1600, Infinity]]);
  // il tratto si muove davvero sullo schermo: due istanti diversi, due disegni diversi
  const istante = async (t) => {
    await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), t);
    return pixel(page, "#i", 0.1, 0.3, 0.5, 0.7, 0.9);
  };
  const [prima, dopo] = [await istante(500), await istante(1100)];
  assert.notDeepEqual(prima, dopo);
  assert.ok([prima, dopo].every((l) => l.some((c) => contrasto(c, [236, 233, 225]) >= 3)), "il tratto si vede sul fondo");
  await page.evaluate(() => { const p = document.getElementById("i"); p.max = 40; p.value = 20; });
  assert.deepEqual(await anim(), []);
  assert.deepEqual(await pixel(page, "#i", 0.25, 0.75), [[28, 27, 25], [236, 233, 225]]);
  await contesto.close();
});

test("movimento ridotto: nessuno spostamento, righe ferme su tutta la barra", async () => {
  const { page, contesto } = await banco(misure(390, { reducedMotion: "reduce" }), av("i", { stato: "In corso", valore: null }));
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  const colori = await pixel(page, "#i", ...Array.from({ length: 60 }, (_, i) => 0.05 + i * 0.015));
  for (const meta of [colori.slice(0, 30), colori.slice(30)]) {
    assert.ok(meta.some((c) => contrasto(c, [236, 233, 225]) >= 3) && meta.some((c) => contrasto(c, [236, 233, 225]) < 1.2), "a righe in tutta la barra");
  }
  await contesto.close();
});

test("colori forzati: contorno e pieno di sistema, anche con tinta, errore e durata sconosciuta", async () => {
  const { page, contesto } = await banco(misure(390, { forcedColors: "active" }), av("m", { valore: 20, classe: "tinta-giallo" }) + av("e", { valore: 20, dopo: errore }) + av("i", { valore: null }));
  for (const id of ["m", "e", "i"]) assert.deepEqual(await stile(page, `#${id}`, "borderTopStyle", "borderTopWidth", "forcedColorAdjust"), ["solid", "1px", "none"], id);
  for (const id of ["m", "e"]) {
    const [pieno, fondo] = await pixel(page, `#${id}`, 0.25, 0.75);
    assert.deepEqual([pieno, fondo], [[0, 0, 0], [255, 255, 255]], id);
  }
  await page.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 800; }));
  const tratto = await pixel(page, "#i", 0.2, 0.35, 0.5, 0.65, 0.8);
  assert.ok(tratto.some((c) => contrasto(c, [255, 255, 255]) >= 3), `${tratto}`);
  await contesto.close();
});

test("il nome della barra è l'etichetta; senza script la barra c'è", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  assert.equal(await page.getByRole("progressbar", { name: "Invio delle ricevute" }).count(), 1);
  assert.equal(await page.getByRole("progressbar").count(), await page.locator("progress").count());
  assert.equal((await scatola(page, "#av-meta")).height, 8);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("la fine si annuncia con window.pindot.parla, come dice la pagina", async () => {
  const { page, contesto } = await banco(misure(390), av("x"));
  await page.evaluate(() => window.pindot.parla(document.getElementById("x"), "Esportazione finita"));
  await page.waitForFunction(() => document.querySelector('[aria-live="polite"]').textContent === "Esportazione finita");
  await contesto.close();
});

test("in stampa, anche senza «grafica in background», la barra c'è", async () => {
  const { page, contesto } = await banco(misure(1440), av("p"));
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(await stile(page, "#p", "printColorAdjust"), ["exact"]);
  await contesto.close();
});

// in una card che non è fatta di righe l'avanzamento sta com'è
const nudo = async (html, larghezza = 390, stileApp = "") => {
  const r = await apri(amb.browser, amb.url(PAGINA), misure(larghezza));
  await r.page.evaluate(([html, stileApp]) => {
    document.querySelector("main").innerHTML = html;
    if (stileApp) document.head.insertAdjacentHTML("beforeend", `<style>${stileApp}</style>`);
  }, [html, stileApp]);
  return r;
};
const bordi = (page, sel) => page.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return [s.paddingTop, s.paddingLeft, s.borderTopWidth, s.borderBottomWidth].join(" "); });

test("card con altri contenuti: l'avanzamento non prende rientro né fili, e nemmeno ciò che lo segue", async () => {
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await nudo(`<div class="card"><h2>Fase</h2><p>04:00</p>${av("a")}<p id="dopo">Poi il fissaggio</p></div>
      <div class="card"><form><h2>Fase</h2>${av("b")}<p id="dopo-b">Poi</p></form></div>`, larghezza);
    for (const sel of ["#b-a", "#dopo", "#b-b", "#dopo-b"]) assert.equal(await bordi(page, sel), "0px 0px 0px 0px", sel);
    await contesto.close();
  }
});

test("card di righe: titolo per i lettori di schermo, campi nascosti, errori e menu non la cambiano", async () => {
  const { page, contesto } = await nudo(`<div class="card"><h2 class="sr">Lavori</h2><input type="hidden"><p class="err"></p><div class="drow" id="r"><span class="drow-t">Uno</span></div>${av("a")}<button type="button" class="trow" id="dopo">Due</button><dialog class="menu" id="m"></dialog></div>
    <div class="card"><div class="srighe"><div class="srow"><span class="srow-d">1 gen</span></div></div><form><input type="hidden">${av("b")}<button class="trow" id="dopo-b">Tre</button></form></div>`);
  assert.equal(await bordi(page, "#b-a"), "16px 16px 1px 0px");
  assert.equal(await bordi(page, "#dopo"), "16px 16px 1px 0px");
  assert.equal(await bordi(page, "#b-b"), "16px 16px 0px 0px", "primo del suo modulo");
  assert.equal(await bordi(page, "#dopo-b"), "16px 16px 1px 0px");
  await contesto.close();
});

test("una classe dell'app, da sola, toglie rientro e fili", async () => {
  const { page, contesto } = await nudo(`<div class="card"><div class="trow">Uno</div>${av("a", { classe: "mia" })}<div class="mia" id="dopo">Due</div></div>`, 390, ".mia{padding:0;border:0}");
  for (const sel of ["#b-a", "#dopo"]) assert.equal(await bordi(page, sel), "0px 0px 0px 0px", sel);
  await contesto.close();
});

test("a ogni testo nuovo il figlio dell'avanzamento commuta data-mosso, una volta sola per consegna", async () => {
  const { page, contesto, errori } = await banco(misure(390), av("a", { dopo: '<p class="err" role="alert"></p>' }));
  const mossi = () => page.locator(".avanzamento>*").evaluateAll((f) => f.map((e) => e.hasAttribute("data-mosso")));
  assert.deepEqual(await mossi(), [false, false, false]);
  // l'errore che si scrive e si toglie, il conto che cambia (due livelli sotto), due testi e due modifiche insieme
  for (const [passo, attesi] of [
    [() => { document.querySelector(".err").textContent = "Connessione persa."; }, [false, false, true]],
    [() => { document.querySelector(".err").textContent = ""; }, [false, false, false]],
    [() => { document.querySelector(".avanzamento-t>span").firstChild.data = "13 di 40"; }, [true, false, false]],
    [() => { const e = document.querySelector(".err"); e.textContent = "No"; e.append("."); document.querySelector(".avanzamento-t>span").textContent = "14 di 40"; }, [false, false, true]],
  ]) {
    await page.evaluate(passo);
    assert.deepEqual(await mossi(), attesi, String(passo));
  }
  assert.deepEqual(errori, []);
  await contesto.close();
});
