// Comandi in riga: uno per riga, sul filo dei testi del pannello, con o senza modulo; il nome lungo va a capo.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/comandi.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const ic = '<svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#copy"/></svg>';
const BANCO = `<aside class="pannello" aria-label="Prova"><h2 class="scheda-t" id="t">Foto</h2><div class="comandi">
  <button type="button" class="btn nudo">${ic}Sì</button>
  <form method="dialog"><button class="btn nudo">${ic}Prepara la ricevuta per l’iscrizione al coordinamento interprovinciale delle associazioni</button></form>
  <a class="btn nudo" href="#x">${ic}Vai</a><button type="button" class="btn nudo">Precipitevolissimevolmenteprecipitevolissimevolmente</button></div></aside>`;

test("uno per riga, larghi tutti uguali, con icona o parola sul filo del titolo", async () => {
  for (const w of [360, 1440]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(w));
    await page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, BANCO);
    const r = await page.locator(".comandi .btn").evaluateAll((l) => l.map((b) => {
      const x = b.querySelector("svg") || (() => { const r = document.createRange(); r.selectNodeContents(b); return r; })();
      const q = b.getBoundingClientRect();
      return { sopra: q.top, sotto: q.bottom, largo: q.width, inizio: x.getBoundingClientRect().left, fuori: b.scrollWidth - b.clientWidth };
    }));
    const titolo = (await page.locator("#t").boundingBox()).x;
    r.forEach((b, i) => {
      assert.ok(Math.abs(b.inizio - titolo) <= 1, `${w} ${i}: ${b.inizio} invece di ${titolo}`);
      assert.ok(Math.abs(b.largo - r[0].largo) <= 1 && b.fuori <= 0, `${w} ${i}: largo ${b.largo}, fuori ${b.fuori}`);
      if (i) assert.ok(b.sopra >= r[i - 1].sotto - .5, `${w} ${i}: sulla stessa riga`);
    });
    assert.equal(await page.locator(".pannello").evaluate((e) => e.scrollWidth - e.clientWidth), 0, `${w}`);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("in un pannello l'anello del fuoco sta dentro il pulsante, se no i lati si tagliano", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.locator(".pannello .btn.pri").focus();
  await page.keyboard.press("Tab");
  const q = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { in: !!document.activeElement.closest(".comandi"), fuori: parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth), stile: s.outlineStyle }; });
  assert.ok(q.in && q.stile === "solid" && q.fuori <= 0, JSON.stringify(q));
  await contesto.close();
});

// ---------- la pillola di vetro ----------
const PILLOLA = `<div style="width:var(--l,700px);display:flex;flex-direction:column"><div class="comandi vetro" id="p" role="group" aria-label="Vista">
  <a class="btn" id="link" href="#x" aria-current="true">Dettagli</a><a class="btn" id="no" href="#y" aria-current="false">Elenco</a>
  <button type="button" class="btn ib nudo" id="ib" aria-label="Riduci">${ic}</button><span id="z">75 %</span>
  <label class="drow sola" id="int"><span class="drow-t">Margini della pagina</span><input type="checkbox" role="switch" class="sw"></label>
  <form method="dialog"><button class="btn" id="salva">Salva</button></form>
  <button type="button" class="btn" id="premuto" aria-pressed="true">Griglia</button>
  <button type="button" class="btn pericolo" id="via" data-conferma="Rimuovere davvero tutte le foto?">Rimuovi</button></div></div>`;
const pillola = async (w, altro) => {
  const r = await apri(amb.browser, amb.url(PAGINA), misure(w, altro));
  await r.page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, PILLOLA);
  return r;
};
const stile = (page, sel, nomi) => page.locator(sel).evaluate((e, nomi) => nomi.map((n) => getComputedStyle(e)[n]), nomi);
const NIENTE = "rgba(0, 0, 0, 0)";

test("vetro: una riga larga quanto ciò che contiene, a sinistra e sopra il contenuto; dove non ci sta va a capo senza uscire", async () => {
  for (const [w, largo] of [[1440, 1200], [760, 420], [390, 358]]) {
    const { page, contesto, errori } = await pillola(w);
    await page.locator("#p").evaluate((e, l) => e.parentElement.style.setProperty("--l", l + "px"), largo);
    const r = await page.locator("#p").evaluate((p) => {
      const q = p.getBoundingClientRect(), su = p.parentElement.getBoundingClientRect();
      const figli = [...p.querySelectorAll(".btn,#z,#int")].map((e) => e.getBoundingClientRect());
      return { sinistra: q.left - su.left, largo: q.width, disponibile: su.width, fuori: p.scrollWidth - p.clientWidth,
        pieno: figli.reduce((t, f) => t + f.width, 0), righe: new Set(figli.map((f) => Math.round((f.top + f.height / 2) / 10))).size, escono: figli.filter((f) => f.right > q.right + .5 || f.left < q.left - .5).length };
    });
    assert.ok(r.sinistra === 0 && r.fuori <= 0 && r.escono === 0 && r.largo <= r.disponibile + .5, `${w}: ${JSON.stringify(r)}`);
    if (largo === 1200) assert.ok(r.righe === 1 && r.largo < r.pieno + 100, `${w}: ${JSON.stringify(r)}`);
    else assert.ok(r.righe >= 2, `${w}: ${JSON.stringify(r)}`);
    assert.deepEqual(await stile(page, "#p", ["position", "zIndex", "flexDirection", "flexWrap"]), ["relative", "10", "row", "wrap"]);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("vetro: angolo, spazi e pulsanti come nella barra; interruttore senza fondo e alto come i pulsanti; acceso con aria-pressed e aria-current", async () => {
  for (const w of [1440, 390]) {
    const { page, contesto } = await pillola(w);
    assert.deepEqual(await stile(page, "#p", ["borderTopLeftRadius", "paddingTop", "columnGap", "backgroundColor"]), ["26px", "4px", "4px", "rgba(255, 255, 255, 0.76)"]);
    for (const sel of ["#salva", "#ib", "#no"]) assert.equal((await stile(page, sel, ["backgroundColor"]))[0], NIENTE, sel);
    assert.deepEqual(await stile(page, "#int", ["backgroundColor", "boxShadow"]), [NIENTE, "none"]);
    assert.equal((await page.locator("#int").boundingBox()).height, (await page.locator("#salva").boundingBox()).height);
    for (const sel of ["#link", "#premuto"]) {
      const [fondo, ombra] = await stile(page, sel, ["backgroundColor", "boxShadow"]);
      assert.equal(fondo, "rgb(255, 255, 255)", sel);
      assert.match(ombra, /2px inset/, sel);
    }
    assert.equal((await stile(page, "#no", ["boxShadow"]))[0], "none");
    await contesto.close();
  }
});

test("vetro: la conferma chiede accanto, senza spostare i comandi; il fuoco si vede; senza comandi visibili sparisce", async () => {
  const { page, contesto, errori } = await pillola(1440);
  const prima = await page.locator("#via").boundingBox();
  await page.locator("#via").click();
  assert.equal(await page.locator("#via").textContent(), "Rimuovi");
  await page.locator(".etichetta", { hasText: "Rimuovere davvero" }).waitFor();
  assert.deepEqual(await page.locator("#via").boundingBox(), prima);
  await page.keyboard.press("Escape");
  await page.locator("#salva").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  assert.equal((await stile(page, "#salva", ["outlineStyle"]))[0], "solid");
  // solo l'interruttore è ancora un comando; senza nemmeno lui, niente pillola
  await page.locator("#p").evaluate((p) => p.querySelectorAll(".btn").forEach((b) => { b.hidden = true; }));
  assert.equal(await page.locator("#p").isVisible(), true);
  await page.locator("#int").evaluate((e) => { e.hidden = true; });
  assert.equal(await page.locator("#p").isVisible(), false);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("vetro: stampa su fondo pieno, colori forzati col bordo, acceso riconoscibile; senza «vetro» resta una colonna", async () => {
  const s = await pillola(1440);
  await s.page.emulateMedia({ media: "print" });
  assert.deepEqual(await stile(s.page, "#p", ["backgroundColor", "backdropFilter"]), ["rgb(255, 255, 255)", "none"]);
  await s.page.emulateMedia({ media: "screen" });
  await s.page.locator("#p").evaluate((e) => e.classList.remove("vetro"));
  assert.deepEqual(await stile(s.page, "#p", ["flexDirection", "position", "backgroundColor", "paddingTop"]), ["column", "static", NIENTE, "0px"]);
  await s.contesto.close();
  const f = await pillola(1440, { forcedColors: "active" });
  assert.deepEqual(await stile(f.page, "#p", ["borderTopStyle", "borderTopWidth"]), ["solid", "1px"]);
  const fondo = async (sel) => (await stile(f.page, sel, ["backgroundColor"]))[0];
  assert.notEqual(await fondo("#link"), await fondo("#no"));
  assert.equal(await fondo("#link"), await fondo("#premuto"));
  await f.contesto.close();
});

test("vetro: in card pieno il margine lo toglie una classe dell'app; un riquadro scritto nella pillola tiene i suoi fondi", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, `<style>.mia{position:absolute;top:12px;left:12px;margin:0}</style>
    <div class="card pieno" style="position:relative;height:200px"><p>Foto</p><div class="comandi vetro mia" id="mia"><button type="button" class="btn">Uno</button></div></div>
    <div class="card pieno"><p>Foto</p><div class="comandi vetro" id="flusso"><button type="button" class="btn" id="dentro">Uno</button>
      <div popover="manual" id="r" class="card pieno"><button type="button" class="btn" id="applica">Applica</button><label class="drow sola" id="sola"><span class="drow-t">Margini</span><input type="checkbox" role="switch" class="sw"></label></div></div></div>
    <button type="button" class="btn" id="fuori">Uno</button><label class="drow sola" id="libera"><span class="drow-t">Margini</span><input type="checkbox" role="switch" class="sw"></label>`);
  const r = await page.evaluate(() => {
    const s = (id) => getComputedStyle(document.getElementById(id)), m = document.getElementById("mia");
    document.getElementById("r").showPopover();
    return { alto: m.offsetTop, flusso: s("flusso").marginTop, dentro: s("dentro").backgroundColor,
      applica: s("applica").backgroundColor !== "rgba(0, 0, 0, 0)", sola: s("sola").boxShadow === s("libera").boxShadow && s("sola").backgroundColor === s("libera").backgroundColor };
  });
  assert.deepEqual(r, { alto: 12, flusso: "12px", dentro: "rgba(0, 0, 0, 0)", applica: true, sola: true });
  await contesto.close();
});
