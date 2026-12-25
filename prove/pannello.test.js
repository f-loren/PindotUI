// Il pannello di lato: vetro, fermo sotto la barra, scorre da sé; al telefono è un blocco nel flusso.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/pannello.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const campo = (i) => `<div class="fld"><label class="fld-l" for="c${i}">Campo ${i}</label><input class="inp" id="c${i}"></div>`;
// una pagina d'app: barra, pannello alto in una griglia, contenuto lungo
async function banco(larghezza, { barra = true, campi = 20, opzioni } = {}) {
  const r = await apri(amb.browser, amb.url(PAGINA), misure(larghezza, opzioni));
  await r.page.evaluate(([barra, html]) => {
    document.body.innerHTML = `${barra ? '<header class="bar"><div class="bar-nav"><div class="bar-l"><h1 class="bar-title">Soci</h1></div></div></header>' : ""}
      <main style="display:grid;grid-template-columns:var(--larghezza-scheda) 1fr;margin-top:var(--spazio-8)"><aside class="pannello" aria-label="Filtri">${html}</aside><div style="height:300vh"></div></main>`;
  }, [barra, Array.from({ length: campi }, (_, i) => campo(i)).join("")]);
  await r.page.waitForTimeout(250);
  return r;
}
const stile = (page, nomi) => page.locator(".pannello").evaluate((e, nomi) => nomi.map((n) => getComputedStyle(e)[n]), nomi);
const rett = (page, sel) => page.locator(sel).evaluate((e) => { const q = e.getBoundingClientRect(); return { y: q.top, b: q.bottom, h: q.height }; });

test("fermo sotto la barra mentre la pagina scorre; se è alto scorre da sé, senza schiacciare i campi", async () => {
  const { page, contesto, errori } = await banco(1440);
  assert.deepEqual(await stile(page, ["position", "borderTopLeftRadius", "paddingTop", "overscrollBehaviorY", "overflowY"]), ["sticky", "26px", "16px", "contain", "auto"]);
  for (const y of [400, 900]) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(100);
    const [barra, p] = [await rett(page, ".bar"), await rett(page, ".pannello")];
    assert.ok(Math.abs(p.y - barra.b - 12) <= 1, `a ${y}: ${p.y} sotto ${barra.b}`);
    assert.ok(Math.abs(p.b - (844 - 12)) <= 1, `a ${y}: finisce a ${p.b}`);
  }
  assert.deepEqual(await page.locator(".pannello").evaluate((e) => [e.scrollHeight > e.clientHeight, e.querySelector(".inp").offsetHeight, getComputedStyle(e.querySelector(".fld")).marginBottom]), [true, 44, "0px"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("col Tab il campo scelto entra in vista con tutto il suo anello", async () => {
  const { page, contesto } = await banco(1440);
  await page.locator("#c0").focus();
  const fuori = [];
  for (const [tasto, volte] of [["Tab", 19], ["Shift+Tab", 19]]) {
    for (let i = 0; i < volte; i++) {
      await page.keyboard.press(tasto);
      const v = await page.evaluate(() => {
        const q = document.activeElement.getBoundingClientRect(), p = document.querySelector(".pannello").getBoundingClientRect();
        return q.top - 5 >= p.top && q.bottom + 5 <= p.bottom && q.left - 5 >= p.left && q.right + 5 <= p.right ? null : document.activeElement.id;
      });
      if (v) fuori.push(v);
    }
  }
  assert.deepEqual(fuori, []);
  await contesto.close();
});

test("poco contenuto: alto quanto serve anche in griglia; senza barra si ferma in cima", async () => {
  const { page, contesto } = await banco(1440, { barra: false, campi: 1 });
  assert.ok((await rett(page, ".pannello")).h < 200);
  await page.evaluate(() => scrollTo(0, 600));
  await page.waitForTimeout(100);
  assert.ok(Math.abs((await rett(page, ".pannello")).y - 12) <= 1);
  await contesto.close();
});

test("sotto i 760 px è un blocco nel flusso: scorre con la pagina, alto quanto il contenuto", async () => {
  const { page, contesto } = await banco(390);
  assert.deepEqual(await stile(page, ["position", "maxHeight", "overflowY", "paddingTop", "borderTopLeftRadius"]), ["static", "none", "visible", "16px", "26px"]);
  const prima = await rett(page, ".pannello");
  await page.evaluate(() => scrollTo(0, 500));
  await page.waitForTimeout(100);
  assert.equal(Math.round((await rett(page, ".pannello")).y), Math.round(prima.y - 500));
  assert.ok(prima.h > 844);
  await contesto.close();
});

test("vetro; pieno con la trasparenza ridotta; col bordo in colori forzati", async () => {
  const { page, contesto } = await banco(1440);
  assert.match((await stile(page, ["backdropFilter"]))[0], /blur/);
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await page.waitForTimeout(100);
  assert.deepEqual(await stile(page, ["backgroundColor", "backdropFilter"]), ["rgb(255, 255, 255)", "none"]);
  await contesto.close();
  const forzati = await banco(1440, { opzioni: { forcedColors: "active" } });
  assert.deepEqual(await stile(forzati.page, ["borderTopStyle", "borderTopWidth"]), ["solid", "1px"]);
  await forzati.contesto.close();
});

test("l'errore sta vicino al suo campo e staccato da quello dopo", async () => {
  const { page, contesto } = await banco(1001, { campi: 0 });
  await page.locator(".pannello").evaluate((p, html) => { p.innerHTML = `<form>${html[0]}<span class="err">Scrivi il nome</span>${html[1]}</form>`; }, [campo(1), campo(2)]);
  const [a, e, b] = [await rett(page, ".fld:first-child"), await rett(page, ".err"), await rett(page, ".fld:last-child")];
  assert.deepEqual([e.y - a.b, b.y - e.b], [8, 12]);
  await contesto.close();
});

test("in stampa il pannello esce tutto", async () => {
  const { page, contesto } = await banco(1440);
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(await stile(page, ["position", "maxHeight", "overflowY"]), ["static", "none", "visible"]);
  await contesto.close();
});

test("«alto»: a tutta altezza anche con poco dentro, da 760 px; sotto e in stampa resta un blocco", async () => {
  for (const [larghezza, barra] of [[760, true], [1440, true], [1440, false]]) {
    const { page, contesto } = await banco(larghezza, { barra, campi: 1 });
    await page.locator(".pannello").evaluate((e) => e.classList.add("alto"));
    const alto = (await rett(page, ".pannello")).h;
    assert.equal(alto, 844 - (barra ? 44 + 24 : 12) - 12, `${larghezza} ${barra}`);
    assert.equal(`${alto}px`, (await stile(page, ["maxHeight"]))[0]);
    await page.emulateMedia({ media: "print" });
    assert.ok((await rett(page, ".pannello")).h < 200, "in stampa");
    await contesto.close();
  }
  const { page, contesto } = await banco(759, { campi: 1 });
  await page.locator(".pannello").evaluate((e) => e.classList.add("alto"));
  assert.ok((await rett(page, ".pannello")).h < 200, "sotto i 760");
  await contesto.close();
});
