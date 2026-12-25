// Riepilogo che resta in alto: sotto la barra, il fuoco non resta coperto, al telefono non si mangia lo schermo.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/riepilogo.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const BARRA = (cls) => `<header class="bar ${cls}"><div class="bar-nav"><div class="bar-l"><h1 class="bar-title">Importa</h1></div></div></header>`;
const corpo = (barra, titolo = "12 foto scelte") => `${barra}<main><div class="card riepilogo"><div class="riepilogo-t"><strong>${titolo}</strong><span class="hint">Da 2 rullini</span></div><div class="riepilogo-az"><button type="button" class="btn pri" id="copia">Copia</button></div></div>
  ${Array.from({ length: 60 }, (_, i) => `<p><button type="button" class="btn" id="n${i}">Riga ${i}</button></p>`).join("")}</main>`;

async function banco(opzioni, html) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((h) => { document.body.innerHTML = h; }, html);
  await r.page.waitForTimeout(150);
  return r;
}
const riquadri = (page) => page.evaluate(() => {
  const r = document.querySelector(".riepilogo").getBoundingClientRect();
  const b = document.querySelector(".bar")?.getBoundingClientRect();
  return { sopra: r.top, sotto: r.bottom, alto: r.height, barra: b ? b.bottom : 0, coperto: !document.querySelector(".riepilogo").contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) };
});

for (const [nome, barra] of [["senza barra", ""], ["sotto la barra", BARRA("")], ["sotto la barra fissa", BARRA("fissa")]]) {
  test(`${nome}: resta in alto sopra ciò che scorre, e ciò che riceve il fuoco non resta coperto`, async () => {
    for (const w of [390, 1440]) {
      const { page, contesto } = await banco(misure(w), corpo(barra));
      await page.evaluate(() => scrollTo(0, 900));
      await page.waitForTimeout(100);
      const q = await riquadri(page);
      assert.ok(q.sopra >= q.barra - .5 && q.sopra <= q.barra + 32, `${w} ${JSON.stringify(q)}`);
      assert.equal(q.coperto, false);
      // indietro dal fondo: ogni fuoco sta sotto il riepilogo, non dietro
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      await page.locator("#n40").focus();
      for (let i = 39; i >= 8; i--) {
        await page.keyboard.press("Shift+Tab");
        const [alto, fondo] = await page.evaluate(() => [document.activeElement.getBoundingClientRect().top, document.querySelector(".riepilogo").getBoundingClientRect().bottom]);
        assert.ok(alto >= fondo - .5, `${w} n${i}: ${alto} sotto ${fondo}`);
      }
      const prima = await page.evaluate(() => scrollY);
      await page.locator("#copia").focus();
      await page.waitForTimeout(50);
      assert.equal(await page.evaluate(() => scrollY), prima, "il fuoco nel riepilogo non muove la pagina");
      await contesto.close();
    }
  });
}

test("al telefono non si mangia lo schermo, le parole lunghe non escono, di traverso scorre con la pagina", async () => {
  const lungo = `${"Passata su /Volumi/ArchivioFotograficoStorico_copia_di_sicurezza ".repeat(12)}`;
  const { page, contesto } = await banco(misure(360), corpo(BARRA(""), lungo));
  let q = await riquadri(page);
  assert.ok(q.alto <= 844 * .4 + 1, `${q.alto}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.ok(await page.locator(".riepilogo").evaluate((e) => e.scrollHeight > e.clientHeight && e.scrollWidth <= e.clientWidth), "ciò che non ci sta scorre dentro");
  await page.setViewportSize({ width: 740, height: 360 });
  await page.evaluate(() => scrollTo(0, 2000));
  await page.waitForTimeout(100);
  q = await riquadri(page);
  assert.ok(q.sotto < 0, "di traverso non resta fermo");
  await contesto.close();
});

test("nascosto non lascia spazio riservato", async () => {
  const { page, contesto } = await banco(misure(1440), corpo(BARRA("")));
  const spazio = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
  const prima = await spazio();
  await page.locator(".riepilogo").evaluate((e) => { e.hidden = true; });
  assert.ok(await spazio() < prima, "resta solo lo spazio della barra");
  await contesto.close();
});
