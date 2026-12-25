// Ricerca con le parole: pillole, tastiera, incollare, modulo, errore, spento, senza script.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, esamina } = require("./aiuto");

const PAGINA = "campionario/pezzi/parole.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const campo = (id, altro = "", nome = id) => `<div class="fld"><label class="fld-l" for="${id}">Parole ${id}</label><input class="inp" id="${id}" name="${nome}" data-parole ${altro}></div>`;
const BANCO = `<form id="f">${campo("p", 'value="porto, sera"', "q")}<button class="btn" id="vai">Vai</button><button type="reset" class="btn" id="azzera">Azzera</button></form>
  <label class="fld"><span class="fld-l">Avvolta</span><input class="inp" id="w" name="w" data-parole value="uno"></label>
  <form id="o" data-errori>${campo("ob", "required")}<button class="btn" id="salva">Salva</button></form>
  <form id="s"><fieldset id="fs">${campo("fe", 'value="a, b"')}</fieldset>${campo("ro", 'value="c" readonly')}</form>
  <div id="dopo"></div>`;

async function banco(opzioni = misure(1440)) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.inviati = [];
    window.cambi = [];
    document.addEventListener("submit", (e) => { e.preventDefault(); window.inviati.push([...new FormData(e.target).values()].join("|")); });
    document.addEventListener("change", (e) => window.cambi.push(e.target.value));
  }, BANCO);
  await r.page.waitForSelector(".parole > #p");
  return r;
}
const pillole = (page, id = "p") => page.locator(`.parole:has(>#${id}) > .pill`).allTextContents();
const inviati = (page) => page.evaluate(() => window.inviati.splice(0));
const cambi = (page) => page.evaluate(() => window.cambi.splice(0));
const detto = async (page) => { await page.waitForTimeout(250); return page.locator(".sr[aria-live]").textContent(); };

test("Invio e virgola fanno la pillola; vuoti e doppioni no; a campo vuoto Invio invia un valore solo", async () => {
  const { page, contesto, errori } = await banco();
  assert.deepEqual(await pillole(page), ["porto", "sera"]);
  assert.equal(await page.locator("#p").evaluate((e) => e.value), "porto, sera");
  const p = page.locator("#p");
  await p.pressSequentially("mare");
  await p.press("Enter");
  assert.deepEqual(await pillole(page), ["porto", "sera", "mare"]);
  assert.deepEqual(await inviati(page), [], "con la parola scritta non invia");
  assert.equal(await detto(page), "Aggiunta «mare»");
  assert.deepEqual(await cambi(page), ["porto, sera, mare"]);
  await p.pressSequentially("  PORTO ,  , sale,");
  assert.deepEqual(await pillole(page), ["porto", "sera", "mare", "sale"]);
  assert.deepEqual(await cambi(page), ["porto, sera, mare, sale"]);
  await p.press("Enter");
  assert.deepEqual(await inviati(page), ["porto, sera, mare, sale"]);
  await p.pressSequentially("faro");
  await page.locator("#vai").click();
  assert.deepEqual(await inviati(page), ["porto, sera, mare, sale, faro"], "anche la parola ancora in scrittura");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("incollare «a, b, c» ne fa tre; Backspace a campo vuoto e «Togli» ne tolgono una, e il fuoco torna al campo", async () => {
  const { page, contesto } = await banco(misure(1440, { permissions: ["clipboard-read", "clipboard-write"] }));
  const p = page.locator("#p");
  await page.evaluate(() => navigator.clipboard.writeText("alba, molo, vela"));
  await page.locator("#p").focus();
  await page.keyboard.press("ControlOrMeta+v");
  assert.deepEqual(await pillole(page), ["porto", "sera", "alba", "molo", "vela"]);
  assert.equal(await p.evaluate((e) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").get.call(e)), "");
  await cambi(page);
  await p.press("Backspace");
  assert.deepEqual(await pillole(page), ["porto", "sera", "alba", "molo"]);
  assert.equal(await detto(page), "Tolta «vela»");
  await p.pressSequentially("x");
  await p.press("Backspace");
  assert.equal((await pillole(page)).length, 4, "con del testo Backspace cancella il testo");
  await page.getByRole("button", { name: "Togli «sera»" }).click();
  assert.deepEqual(await pillole(page), ["porto", "alba", "molo"]);
  assert.equal(await page.evaluate(() => document.activeElement.id), "p");
  assert.deepEqual(await cambi(page), ["porto, sera, alba, molo", "porto, alba, molo"]);
  await page.getByRole("button", { name: "Togli «porto»" }).press("Enter");
  assert.deepEqual(await pillole(page), ["alba", "molo"]);
  await contesto.close();
});

test("value si legge e si scrive; reset torna com'era; l'etichetta porta al campo; vale per i campi nati dopo", async () => {
  const { page, contesto } = await banco();
  await page.locator("#p").evaluate((e) => { e.value = "uno, due,, uno"; });
  assert.deepEqual(await pillole(page), ["uno", "due"]);
  assert.equal(await page.locator("#p").evaluate((e) => e.value), "uno, due");
  await page.locator("#p").pressSequentially("tre");
  await page.locator("#azzera").click();
  await page.waitForTimeout(50);
  assert.equal(await page.locator("#p").evaluate((e) => e.value), "porto, sera");
  assert.deepEqual(await pillole(page), ["porto", "sera"]);
  await page.getByText("Avvolta").click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "w");
  assert.deepEqual(await pillole(page, "w"), ["uno"]);
  await page.locator("#dopo").evaluate((d) => { d.innerHTML = '<input class="inp" id="n" data-parole aria-label="Nuovo" value="x, y">'; });
  await page.waitForSelector(".parole > #n");
  assert.deepEqual(await pillole(page, "n"), ["x", "y"]);
  await contesto.close();
});

test("value di partenza scritto senza spazi non sembra cambiato", async () => {
  const { page, contesto } = await banco();
  await page.locator("#dopo").evaluate((d) => { d.innerHTML = '<input class="inp" id="n" data-parole aria-label="Nuovo" value="x,y, x">'; });
  await page.waitForSelector(".parole > #n");
  assert.deepEqual(await page.locator("#n").evaluate((e) => [e.value, e.defaultValue]), ["x, y", "x, y"]);
  await contesto.close();
});

test("obbligatorio con errore, spento e sola lettura come negli altri campi", async () => {
  const { page, contesto } = await banco();
  await page.locator("#salva").click();
  await page.locator("#o .fld .err").waitFor({ timeout: 3000 });
  assert.equal(await page.locator("#ob").getAttribute("aria-invalid"), "true");
  assert.deepEqual(await inviati(page), []);
  await page.locator("#ob").pressSequentially("mare");
  await page.locator("#ob").press("Enter");
  await page.locator("#o .fld .err").waitFor({ state: "detached", timeout: 3000 }); // la riga se ne va un attimo dopo, apposta
  await page.locator("#salva").click();
  assert.deepEqual(await inviati(page), ["mare"]);
  await page.locator("#fs").evaluate((f) => { f.disabled = true; });
  await page.waitForTimeout(50);
  assert.equal(await page.locator("#fs .parole-x:disabled").count(), 2);
  assert.equal(await page.locator(".parole:has(>#ro) .parole-x:disabled").count(), 1);
  assert.equal(await page.locator(".parole-x:disabled:visible").count(), 0, "la ✕ che non toglie non si vede");
  await page.locator("#ro").press("Backspace");
  assert.deepEqual(await pillole(page, "ro"), ["c"]);
  assert.deepEqual(await page.locator("#s").evaluate((f) => [...new FormData(f)]), [["ro", "c"]]);
  await contesto.close();
});

test("col dito i bersagli sono 44 e non si sovrappongono; niente scorre di lato, nemmeno con parole lunghissime", async () => {
  for (const [w, hash] of [[360, ""], [390, "#grande"], [390, "#compatta"]]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + hash), misure(w));
    const x = await page.locator(".parole-x:visible").evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    assert.ok(x.length >= 5);
    for (const [i, a] of x.entries()) {
      assert.ok(a[2] - a[0] >= 43.9 && a[3] - a[1] >= 43.9, `${w}: ${a}`);
      for (const b of x.slice(i + 1)) assert.ok(!(a[0] < b[2] - .5 && b[0] < a[2] - .5 && a[1] < b[3] - .5 && b[1] < a[3] - .5), `${w}: si sovrappongono ${a} ${b}`);
    }
    const esame = await page.evaluate(esamina, true);
    assert.deepEqual([esame.contrasti, esame.piccoli, esame.largo], [[], [], w], `${w}${hash}`);
    await contesto.close();
  }
});

test("senza script è un campo di testo con le parole separate da virgola", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  const c = page.locator("input[data-parole]").first();
  assert.equal(await c.inputValue(), "porto, sera");
  assert.equal(await page.locator(".parole-x").count(), 0);
  assert.ok(await c.getAttribute("name"));
  await contesto.close();
});

test("la tastiera che compone: Invio conferma la parola e non invia", async () => {
  const { page, contesto } = await banco();
  await page.locator("#p").focus();
  const cdp = await contesto.newCDPSession(page);
  const invio = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" };
  await cdp.send("Input.imeSetComposition", { text: "mare", selectionStart: 4, selectionEnd: 4 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...invio });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...invio });
  await page.waitForTimeout(100);
  assert.deepEqual(await inviati(page), []);
  assert.deepEqual(await pillole(page), ["porto", "sera", "mare"]);
  assert.equal(await page.locator("#p").evaluate((e) => e.value), "porto, sera, mare");
  await contesto.close();
});

test("obbligatorio: i soli spazi non valgono, e required cambiato dall'app vale", async () => {
  const { page, contesto } = await banco();
  const ob = page.locator("#ob");
  await ob.pressSequentially("   ");
  await ob.press("Enter");
  await page.locator("#o .fld .err").waitFor({ timeout: 3000 });
  assert.deepEqual(await inviati(page), []);
  assert.equal(await ob.getAttribute("aria-invalid"), "true");
  await ob.pressSequentially("mare");
  await ob.press("Enter");
  await ob.press("Enter");
  assert.deepEqual(await inviati(page), ["mare"]);
  const r = await page.evaluate(async () => {
    const e = document.getElementById("p"), esiti = [], passa = () => new Promise((f) => setTimeout(f));
    e.required = true; esiti.push(e.checkValidity());
    e.value = ""; esiti.push(e.checkValidity());
    e.value = "x"; e.required = false; e.value = ""; esiti.push(e.checkValidity());
    e.value = "x"; e.setAttribute("required", ""); await passa(); esiti.push(e.checkValidity());
    e.value = ""; await passa(); esiti.push(e.checkValidity());
    return esiti;
  });
  assert.deepEqual(r, [true, false, true, true, false]);
  await contesto.close();
});

test("due campi con lo stesso name inviano tutti e due", async () => {
  const { page, contesto } = await banco();
  const r = await page.evaluate(async () => {
    document.getElementById("dopo").innerHTML = '<form id="n"><input name="a" value="normale"><input name="a" data-parole value="uno, due"><input name="a" data-parole value="tre"><input name="b" data-parole value="a"><input name="b"><select name="b" multiple><option selected>s1<option selected>s2</select><input type="checkbox" name="b" value="no"><input name="b" data-parole><input name="b" data-parole value="c"></form>';
    await new Promise((f) => setTimeout(f));
    const f = new FormData(document.getElementById("n"));
    return [f.getAll("a"), f.getAll("b")];
  });
  assert.deepEqual(r, [["normale", "uno, due", "tre"], ["a", "", "s1", "s2", "", "c"]]);
  await contesto.close();
});

test("campo clonato, sostituito, spostato: le pillole sono sempre le sue", async () => {
  const { page, contesto, errori } = await banco();
  const r = await page.evaluate(async () => {
    const passa = () => new Promise((f) => setTimeout(f)), dopo = document.getElementById("dopo"), p = document.getElementById("p");
    const vedi = (dove) => { const e = dove.querySelector("input"); return [e.value, dove.querySelectorAll(".pill").length, dove.querySelectorAll(".parole").length]; };
    const esiti = [];
    p.value = "porto, mare, sale";
    dopo.append(p.closest(".fld").cloneNode(true));
    await passa(); esiti.push(vedi(dopo));
    dopo.querySelector(".parole-x").click(); esiti.push(vedi(dopo));
    dopo.innerHTML = dopo.innerHTML; await passa(); esiti.push(vedi(dopo));
    const nuovo = document.createElement("input"); nuovo.dataset.parole = ""; nuovo.value = "x, y";
    dopo.querySelector("input").replaceWith(nuovo); await passa(); esiti.push(vedi(dopo));
    const copia = p.closest(".fld").cloneNode(true); copia.querySelector("input").value = "z";
    dopo.replaceChildren(copia); await passa(); esiti.push(vedi(dopo));
    dopo.innerHTML = ""; dopo.append(p); await passa(); esiti.push(vedi(dopo), [document.querySelectorAll("#f .pill").length]);
    return esiti;
  });
  assert.deepEqual(r, [["porto, mare, sale", 3, 1], ["mare, sale", 2, 1], ["mare, sale", 2, 1], ["x, y", 2, 1], ["z", 1, 1], ["porto, mare, sale", 3, 1], [0]]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("tornando con Indietro ci sono le parole di prima, e il reset riparte da quelle della pagina", async () => {
  const contesto = await amb.browser.newContext(misure(900));
  const page = await contesto.newPage();
  await page.route("**/prova.html*", (r) => r.fulfill({ contentType: "text/html", headers: { "cache-control": "no-store" }, body: `<!DOCTYPE html><script defer src="/pindot/pindot.js"></script><form action="/altra.html"><input id="p" name="p" data-parole value="porto,sera"><button id="vai">Vai</button><button type="reset">Azzera</button></form>` }));
  await page.route("**/altra.html*", (r) => r.fulfill({ contentType: "text/html", body: "<p>altra" }));
  await page.goto(amb.url("prova.html"));
  for (const [togli, scrivi, atteso] of [[1, "mare,fa", "porto, mare, fa"], [2, "", "porto"], [1, "", ""], [0, "mare", "mare"]]) {
    for (let i = 0; i < togli; i++) await page.locator("#p").press("Backspace");
    await page.locator("#p").pressSequentially(scrivi);
    await page.locator("#vai").click();
    await page.waitForURL("**/altra.html*");
    await page.goBack();
    await page.waitForSelector(".parole");
    await page.waitForTimeout(100);
    assert.equal(await page.locator("#p").evaluate((e) => e.value), atteso);
  }
  await page.locator("[type=reset]").click();
  await page.waitForTimeout(50);
  assert.equal(await page.locator("#p").evaluate((e) => e.value), "porto, sera");
  await contesto.close();
});

test("nodo data-parole rimosso nello stesso giro: nessun errore e il campo accanto si monta", async () => {
  const { page, contesto, errori } = await banco();
  const montato = await page.evaluate(async () => {
    const a = document.createElement("input"); a.dataset.parole = "";
    const b = document.createElement("input"); b.dataset.parole = ""; b.id = "vicino"; b.value = "alfa, beta";
    document.body.append(a, b);
    a.remove();
    await new Promise((ok) => setTimeout(ok, 50));
    return [...document.querySelectorAll(".parole:has(>#vicino) > .pill")].map((p) => p.textContent);
  });
  assert.deepEqual(montato, ["alfa", "beta"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});
