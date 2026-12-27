// Tendina dei filtri e cerca: menu, scelta, a capo, ✕ di filtro e di ricerca.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, esamina } = require("./aiuto");

const PAGINA = "campionario/pezzi/filtri.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const ic = (n) => `<svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#${n}"/></svg>`;
const cerca = (id, altro = 'placeholder="Cerca"') => `<div class="cerca">${ic("search")}<input type="search" class="inp" id="${id}" aria-label="Cerca" ${altro}><button type="button" class="cerca-x" aria-label="Svuota la ricerca">${ic("x")}</button></div>`;
const BANCO = `<form id="f">${cerca("c")}<button type="reset" class="btn">Azzera</button></form>
  <dialog id="finestra" aria-label="Finestra">${cerca("d")}</dialog>${cerca("piena", 'placeholder="Cerca" value="abc"')}${cerca("spento", 'placeholder="Cerca" value="abc" disabled')}`;
const ix = (id) => `.cerca:has(#${id}) .cerca-x`;

async function banco(opzioni = misure(1440), html = BANCO) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.sentiti = [];
    for (const t of ["input", "change"]) document.addEventListener(t, (e) => window.sentiti.push(`${t} ${e.target.id} «${e.target.value}»`));
  }, html);
  return r;
}

test("la tendina apre il menu coi conti; la voce scelta ha il contorno; la freccia si gira", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  const t = page.locator('.tendina[popovertarget="t-anno2"]');
  await t.click();
  const m = page.locator("#t-anno2");
  assert.ok(await m.isVisible());
  assert.equal(await t.getAttribute("aria-expanded"), "true");
  assert.match(await t.evaluate((e) => new Promise((ok) => setTimeout(() => ok(getComputedStyle(e.querySelector(".ic")).transform), 350))), /matrix\(-1, /);
  assert.equal(await m.locator(".menu-v[aria-current]").evaluate((e) => getComputedStyle(e).boxShadow), "rgb(28, 27, 25) 0px 0px 0px 2px inset");
  assert.equal(await m.locator(".tendina-n").first().textContent(), "24");
  assert.equal(await t.evaluate((e) => getComputedStyle(e).boxShadow), "rgb(28, 27, 25) 0px 0px 0px 2px inset");
  // nome detto: «Anno: 2026»
  assert.match(await page.locator("body").ariaSnapshot(), /Anno: 2026/);
  await t.click();
  assert.equal(await m.isVisible(), false);
  await contesto.close();
});

test("valore e voce lunghi vanno a capo senza uscire, a 360 col testo grande; la ✕ va a capo con la sua tendina; 44 col dito", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + "#grande"), misure(360));
  const fuori = () => page.evaluate(() => [...document.querySelectorAll(".tendina, .tendina-x")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || e.scrollWidth > e.clientWidth; }).length);
  assert.equal(await fuori(), 0);
  for (const gruppo of await page.locator(".tendine > span:has(.tendina-x)").all()) {
    const [a, b] = [await gruppo.locator(".tendina").boundingBox(), await gruppo.locator(".tendina-x").boundingBox()];
    assert.ok(b.x >= a.x + a.width && b.y < a.y + a.height, "la ✕ resta accanto");
    assert.ok(b.width >= 44 && b.height >= 44 && a.height >= 44);
  }
  await page.locator('.tendina[popovertarget="t-settore2"]').tap();
  await page.waitForTimeout(500);
  const r = await page.evaluate(esamina, true);
  assert.deepEqual([r.contrasti, r.piccoli, r.largo], [[], [], 360]);
  assert.ok(await page.locator("#t-settore2").evaluate((m) => m.scrollWidth <= m.clientWidth));
  assert.ok((await page.locator("#t-settore2 .tendina-n").last().boundingBox()).height < 40, "il conto enorme resta su una riga");
  await contesto.close();
});

test("il doppio clic e il doppio tocco sulla tendina non scelgono una voce", async () => {
  for (const opzioni of [misure(1440), misure(390)]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), opzioni);
    await page.evaluate(() => { window.scelte = 0; document.addEventListener("click", (e) => { if (e.target.closest(".menu-v")) { e.preventDefault(); window.scelte++; } }); });
    const b = await page.locator('.tendina[popovertarget="t-anno"]').boundingBox();
    if (opzioni.hasTouch) { await page.touchscreen.tap(b.x + 30, b.y + 20); await page.touchscreen.tap(b.x + 30, b.y + 20); }
    else await page.mouse.dblclick(b.x + 30, b.y + 20);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.scelte), 0);
    await contesto.close();
  }
});

test("la ✕ compare solo con del testo, anche dopo un reset o un valore scritto da script; non sui campi spenti", async () => {
  const { page, contesto } = await banco();
  const vista = (id) => page.locator(ix(id)).isVisible();
  assert.deepEqual([await vista("c"), await vista("piena"), await vista("spento")], [false, true, false]);
  await page.locator("#c").fill("rossi");
  assert.equal(await vista("c"), true);
  await page.getByRole("button", { name: "Azzera" }).click();
  assert.equal(await vista("c"), false);
  await page.evaluate(() => { document.getElementById("c").value = "x"; });
  assert.equal(await vista("c"), true);
  await contesto.close();
});

test("la ✕ svuota, tiene il fuoco nel campo e avvisa l'app; 44 px; nome in italiano e modificabile; vale per i campi nati dopo", async () => {
  for (const opzioni of [misure(1440), misure(390)]) {
    const { page, contesto } = await banco(opzioni);
    await page.locator("#c").fill("rossi");
    await page.evaluate(() => { window.sentiti = []; window.fuori = 0; document.getElementById("c").addEventListener("blur", () => window.fuori++); });
    const x = page.locator(ix("c"));
    const b = await x.boundingBox();
    assert.ok(b.width >= 44 && b.height >= 44);
    if (opzioni.hasTouch) await x.tap(); else await x.click();
    assert.equal(await page.locator("#c").inputValue(), "");
    assert.equal(await page.evaluate(() => document.activeElement.id), "c");
    assert.equal(await page.evaluate(() => window.fuori), 0, "il campo non perde il fuoco: la tastiera del telefono resta");
    assert.deepEqual(await page.evaluate(() => window.sentiti), ["input c «»", "change c «»"]);
    assert.equal(await x.isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Svuota la ricerca" }).count(), 1);
    await page.locator(ix("piena")).focus(); // arrivati col Tab: il cursore finisce nel campo lo stesso
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => [document.getElementById("piena").value, document.activeElement.id]), ["", "piena"]);
    await page.locator("#piena").fill("abc");
    await page.locator(ix("piena")).evaluate((e) => e.setAttribute("aria-label", "Togli il testo"));
    assert.equal(await page.getByRole("button", { name: "Togli il testo" }).count(), 1);
    await page.evaluate((html) => document.querySelector("main").insertAdjacentHTML("beforeend", html), cerca("dopo"));
    await page.locator("#dopo").fill("z");
    await page.locator(ix("dopo")).click();
    assert.equal(await page.locator("#dopo").inputValue(), "");
    await contesto.close();
  }
});

test("la ✕ del browser non c'è", async () => {
  // la sua starebbe in fondo al testo, prima del nostro spazio: un clic lì non deve svuotare
  const { page, contesto } = await banco();
  const campo = page.locator("#piena");
  await campo.focus();
  const b = await campo.boundingBox();
  for (let x = 46; x <= 72; x += 4) await page.mouse.click(b.x + b.width - x, b.y + b.height / 2);
  assert.equal(await campo.inputValue(), "abc");
  await contesto.close();
});

test("in una finestra il primo Esc svuota il campo, il secondo la chiude", async () => {
  const { page, contesto } = await banco();
  await page.evaluate(() => { document.getElementById("finestra").showModal(); });
  await page.locator("#d").fill("abc");
  await page.evaluate(() => { window.sentiti = []; });
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.evaluate(() => [document.getElementById("d").value, document.getElementById("finestra").open, window.sentiti]), ["", true, ["input d «»", "change d «»"]]);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => document.getElementById("finestra").open), false);
  await contesto.close();
});

test("senza script la ✕ della libreria non compare, nemmeno col campo pieno; le tendine si aprono", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  assert.equal(await page.locator(".cerca-x").count(), 2);
  assert.equal(await page.locator(".cerca-x:visible").count(), 0);
  await page.locator('.tendina[popovertarget="t-anno"]').tap();
  assert.ok(await page.locator("#t-anno .menu-v").first().isVisible());
  await contesto.close();
});

// in WebKitGTK «appearance» non la toglie, e qui c'è solo Chromium, che le obbedisce: si guarda la regola
test("con pindot.js la ✕ del browser si toglie con display:none", () => {
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "../pindot/pindot.css"), "utf8");
  assert.match(css, /:root\[data-cerca\] [^{]*::-webkit-search-cancel-button\{display:none\}/);
});

// lo pseudo elemento della ✕ del browser non si legge con getComputedStyle: si clicca dove sta
test("la ✕ del browser resta senza pindot.js; con pindot.js c'è solo quella della libreria", async () => {
  for (const javaScriptEnabled of [false, true]) {
    for (const larghezza of [390, 1440]) {
      const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(larghezza, { javaScriptEnabled }));
      const campo = page.locator(".cerca>.inp").first();
      await campo.fill("abc");
      const [r, fianco] = [await campo.boundingBox(), await campo.evaluate((e) => parseFloat(getComputedStyle(e).paddingRight))];
      await page.mouse.click(r.x + r.width - fianco - 8, r.y + r.height / 2);
      assert.equal(await campo.inputValue(), javaScriptEnabled ? "abc" : "", `${larghezza}, script ${javaScriptEnabled}`);
      if (javaScriptEnabled) {
        await page.locator(".cerca-x").first().click();
        assert.equal(await campo.inputValue(), "");
      }
      await contesto.close();
    }
  }
});

test("colori forzati: contorno a tendine, ✕ e più spesso alla scelta", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { forcedColors: "active" }));
  assert.deepEqual(await page.evaluate(() => ['.tendina:not(.on)', '.tendina.on', '.tendina-x', '.cerca-x'].map((s) => getComputedStyle(document.querySelector(s)).borderTopWidth)), ["1px", "2px", "1px", "1px"]);
  await contesto.close();
});

// la ricerca filtrata dal server, con la ✕ che invia il modulo
test("✕ di tipo submit in un modulo GET: svuota e ricarica; Invio in un campo non svuota", async () => {
  const x = `<button type="submit" class="cerca-x" aria-label="Svuota la ricerca"><svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#x"/></svg></button>`;
  const MODULO = `<form method="get" role="search"><div class="cerca"><input class="inp" id="q" name="q" type="search" aria-label="Cerca" placeholder="Cerca" value="hp5">${x}</div><input class="inp" id="altro" name="a" aria-label="Altro"><button class="btn" id="vai">Cerca</button></form>`;
  const inviato = async (opzioni, gesto) => {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), opzioni);
    await page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, MODULO);
    await Promise.all([page.waitForURL(/\?q=/), gesto(page)]);
    const q = new URL(page.url()).searchParams.get("q");
    await contesto.close();
    return q;
  };
  assert.equal(await inviato(misure(1440), (p) => p.locator(".cerca-x").click()), "");
  assert.equal(await inviato(misure(390), (p) => p.locator(".cerca-x").tap()), "");
  assert.equal(await inviato(misure(1440), async (p) => { await p.locator(".cerca-x").focus(); await p.keyboard.press("Enter"); }), "");
  assert.equal(await inviato(misure(390), async (p) => { await p.locator("#q").focus(); await p.keyboard.press("Enter"); }), "hp5", "Invio nel campo di ricerca");
  assert.equal(await inviato(misure(1440), async (p) => { await p.locator("#altro").focus(); await p.keyboard.press("Enter"); }), "hp5", "Invio in un altro campo");
  // lettore di schermo o comando vocale: lo stesso clic dell'Invio (detail 0, fuoco altrove), senza nessun tasto
  assert.equal(await inviato(misure(390), async (p) => { await p.locator("#q").focus(); await p.locator(".cerca-x").evaluate((e) => e.click()); }), "", "clic senza tasti");
  // anche dopo un Invio di prima che non ha inviato niente
  assert.equal(await inviato(misure(1440), async (p) => {
    await p.evaluate(() => document.addEventListener("keydown", (e) => e.preventDefault(), { once: true }));
    await p.locator("#altro").focus();
    await p.keyboard.press("Enter");
    await p.locator(".cerca-x").evaluate((e) => e.click());
  }), "", "clic dopo un Invio annullato");
  // il rilascio di Invio è finito in un'altra finestra: il clic vero svuota lo stesso
  assert.equal(await inviato(misure(1440), async (p) => {
    await p.evaluate(() => document.addEventListener("keydown", (e) => e.preventDefault(), { once: true }));
    await p.locator("#altro").focus();
    await p.keyboard.down("Enter");
    await p.locator(".cerca-x").click();
  }), "", "clic dopo un Invio mai rilasciato");
});
