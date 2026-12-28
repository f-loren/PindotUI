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
