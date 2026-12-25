// Schede affiancate e vuoto: colonne, pressione e passaggio del mouse, comandi, i tre casi del vuoto.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/schede.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const pagina = (larghezza, hash = "", altro) => apri(amb.browser, amb.url(PAGINA + hash), misure(larghezza, altro));
const stile = (el, nome) => el.evaluate((e, nome) => getComputedStyle(e)[nome], nome);
const colonne = (page) => page.locator(".schede").nth(1).locator(".scheda").evaluateAll((l) => [new Set(l.map((e) => e.offsetLeft)).size, Math.min(...l.map((e) => e.offsetWidth))]);

test("colonne da almeno 272, una sola sul telefono; da sola non si allarga", async () => {
  for (const larghezza of [360, 390, 900, 1440]) {
    const { page, contesto } = await pagina(larghezza);
    const [quante, stretta] = await colonne(page);
    if (larghezza < 520) assert.equal(quante, 1, `${larghezza}`);
    else {
      assert.ok(quante >= 2, `${larghezza}: ${quante} colonne`);
      assert.ok(stretta >= 272, `${larghezza}: ${stretta}`);
      const una = page.locator(".schede").first();
      assert.ok((await una.locator(".scheda").boundingBox()).width < (await una.boundingBox()).width / 1.5);
    }
    await contesto.close();
  }
});

test("il collegamento e il pulsante si toccano tutti: stessa larghezza, testo a sinistra, niente cornice", async () => {
  const { page, contesto } = await pagina(390);
  const [a, b] = [page.locator("a.scheda").first(), page.locator("button.scheda").first()];
  assert.equal((await a.boundingBox()).width, (await b.boundingBox()).width);
  assert.deepEqual([await stile(b, "textAlign"), await stile(b, "borderTopWidth")], ["left", "0px"]);
  assert.equal(await page.locator(":is(a,button).scheda :is(a,button)").count(), 0);
  await contesto.close();
});

test("col mouse si alza di 2 px e premuta si stringe a .98; la scheda con i comandi sta ferma", async () => {
  for (const ridotto of ["no-preference", "reduce"]) {
    const { page, contesto } = await pagina(1440, "", { reducedMotion: ridotto });
    const fermo = ridotto === "reduce";
    for (const sel of ["a.scheda", "button.scheda"]) {
      const s = page.locator(sel).first();
      const [ombra, fondo] = [await stile(s, "boxShadow"), await stile(s, "backgroundColor")];
      await s.hover();
      await page.waitForTimeout(300);
      assert.equal(await stile(s, "transform"), fermo ? "none" : "matrix(1, 0, 0, 1, 0, -2)", sel);
      assert.notEqual(await stile(s, "boxShadow"), ombra, sel);
      await page.mouse.down();
      await page.waitForTimeout(300);
      assert.equal(await stile(s, "transform"), fermo ? "none" : "matrix(0.98, 0, 0, 0.98, 0, 0)", sel);
      // senza scala la pressione si deve vedere lo stesso
      if (fermo) assert.notEqual(await stile(s, "backgroundColor"), fondo, sel);
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    const div = page.locator("div.scheda:has(.btn)").first();
    await div.locator(".btn").first().hover();
    await page.mouse.down();
    await page.waitForTimeout(300);
    assert.equal(await stile(div, "transform"), "none");
    await page.mouse.up();
    await contesto.close();
  }
});

test("col dito il passaggio del mouse non resta attaccato dopo il tocco", async () => {
  const { page, contesto } = await pagina(390);
  const s = page.locator("button.scheda").first();
  const ombra = await stile(s, "boxShadow");
  await s.tap();
  await page.waitForTimeout(400);
  assert.deepEqual([await stile(s, "transform"), await stile(s, "boxShadow")], ["none", ombra]);
  await contesto.close();
});

test("testi lunghissimi: niente esce dalla scheda, anche a 360 col testo grande", async () => {
  for (const hash of ["", "#grande"]) {
    const { page, contesto } = await pagina(360, hash);
    const fuori = await page.evaluate(() => [...document.querySelectorAll(":is(.scheda,.empty) *:not(use)")].filter((e) => {
      const c = e.closest(".scheda,.empty").getBoundingClientRect(), b = e.getBoundingClientRect();
      return b.width && (b.right > c.right + 0.5 || b.left < c.left - 0.5);
    }).map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(fuori, [], hash);
    await contesto.close();
  }
});

test("i tre vuoti: ognuno dice che cosa e offre un comando; il guasto ha l'icona e il ruolo", async () => {
  const { page, contesto } = await pagina(390);
  const casi = await page.locator(".empty").evaluateAll((l) => l.map((e) => ({
    ruolo: e.closest("[role]")?.getAttribute("role") ?? null, comandi: e.querySelectorAll(".btn").length, icona: e.querySelector(":scope>.ic")?.getBoundingClientRect().width ?? 0,
    titolo: getComputedStyle(e.querySelector(".empty-t")).fontWeight,
  })));
  assert.deepEqual(casi, [
    { ruolo: null, comandi: 1, icona: 0, titolo: "500" },
    { ruolo: "status", comandi: 1, icona: 0, titolo: "500" },
    { ruolo: "alert", comandi: 1, icona: 24, titolo: "500" },
  ]);
  assert.match(await page.getByRole("status").innerText(), /«judo»/);
  await contesto.close();
});

test("nessun risultato: il ruolo status sta su un contenitore che resta, la scheda è dentro; anche nel codice", async () => {
  const { page, contesto } = await pagina(390);
  const forme = await page.evaluate(() => [document.querySelector("main"), new DOMParser().parseFromString(document.querySelector(".cam-codice code").textContent, "text/html")]
    .map((d) => { const s = d.querySelector("[role=status]"); return [s.className, s.firstElementChild?.className]; }));
  assert.deepEqual(forme, [["", "empty"], ["", "empty"]]);
  // svuotato dall'app, il contenitore non lascia una scheda bianca
  assert.equal(await page.getByRole("status").evaluate((e) => { e.replaceChildren(); return e.offsetHeight; }), 0);
  await contesto.close();
});

test("il triangolo del guasto è rosso; in una colonna stretta le schede non escono", async () => {
  const { page, contesto } = await pagina(900);
  const rosso = await page.evaluate(() => {
    const p = document.body.appendChild(document.createElement("i"));
    p.style.color = "var(--errore)";
    return getComputedStyle(p).color;
  });
  assert.equal(await stile(page.locator(".empty[role=alert]>.ic"), "color"), rosso);
  const larghe = await page.locator(".schede").nth(1).evaluate((g) => {
    g.style.width = "240px";
    return [...g.children].map((s) => s.offsetWidth);
  });
  assert.deepEqual([...new Set(larghe)], [240]);
  await contesto.close();
});

test("con i colori forzati schede e vuoti hanno il bordo", async () => {
  const { page, contesto } = await pagina(390, "", { forcedColors: "active" });
  assert.deepEqual([...new Set(await page.locator(":is(.scheda,.empty)").evaluateAll((l) => l.map((e) => getComputedStyle(e).borderTopWidth)))], ["1px"]);
  await contesto.close();
});
