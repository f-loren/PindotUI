// Slider: campo e slider dicono lo stesso numero, correzione al «change», reset, elementi nati dopo, limiti cambiati dall'app, senza script.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/slider.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

// slider (s) e campo (c) in una riga; il name su uno dei due
const riga = (id, { val = 40, min = 0, max = 200, step = 5, su = "campo", spento = "", campo = val } = {}) =>
  `<div class="slider-riga"><input type="range" class="slider" id="${id}-s" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${id}" ${su === "slider" ? `name="${id}"` : ""} ${spento}>
  <div class="fld-u"><input class="inp" id="${id}-c" type="number" min="${min}" max="${max}" step="${step}" value="${campo}" aria-label="${id}" ${su === "campo" ? `name="${id}"` : ""} ${spento}><label for="${id}-c">€</label></div></div>`;
const BANCO = `<form id="f" method="get">${riga("q")}${riga("m", { val: 7.5, max: 20, step: 0.5 })}
  <input type="range" class="slider" id="sola" min="80" max="320" value="160" aria-label="Sola">
  <button type="reset" class="btn" id="rimetti">Rimetti</button><button class="btn" id="invia">Invia</button></form>`;

async function banco(opzioni = misure(1440), html = BANCO) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((h) => {
    document.querySelector("main").innerHTML = h;
    window.visti = [];
    for (const tipo of ["input", "change"]) document.addEventListener(tipo, (e) => visti.push(`${tipo} ${e.target.id} ${e.target.value}`));
    document.addEventListener("submit", (e) => { e.preventDefault(); visti.push("submit " + new URLSearchParams(new FormData(e.target))); });
  }, html);
  return r;
}
const stato = (page, id) => page.evaluate((id) => {
  const s = document.getElementById(id + "-s") || document.getElementById(id), c = document.getElementById(id + "-c");
  return [s.value, c && c.value, +(+s.style.getPropertyValue("--p")).toFixed(3)];
}, id);
const visti = (page) => page.evaluate(() => visti.splice(0));
const cambia = (page, fn, arg) => page.evaluate(fn, arg).then(() => page.waitForTimeout(50));

test("si muove lo slider e il campo lo segue, si scrive nel campo e lo slider lo segue; la traccia si riempie", async () => {
  const { page, contesto, errori } = await banco();
  assert.deepEqual(await stato(page, "q"), ["40", "40", 0.2]);
  assert.deepEqual(await stato(page, "sola"), ["160", null, 0.333]);
  await page.locator("#q-s").focus();
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await stato(page, "q"), ["45", "45", 0.225]);
  await page.keyboard.press("End");
  assert.deepEqual(await stato(page, "q"), ["200", "200", 1]);
  await page.locator("#q-c").fill("100");
  assert.deepEqual(await stato(page, "q"), ["100", "100", 0.5]);
  await page.locator("#m-c").fill("2.50"); // lo stesso numero non si riscrive
  await page.locator("#m-c").blur();
  assert.deepEqual(await stato(page, "m"), ["2.5", "2.50", 0.125]);
  await page.locator("#sola").focus();
  await page.keyboard.press("Home");
  assert.deepEqual(await stato(page, "sola"), ["80", null, 0]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("scrivendo un numero fuori dai limiti non si tocca niente; si corregge quando si lascia il campo, e il vuoto torna com'era", async () => {
  const { page, contesto } = await banco();
  const campo = page.locator("#q-c");
  await campo.fill("");
  await campo.pressSequentially("999"); // 9 e 99 sono dentro i limiti, 999 no
  assert.deepEqual(await stato(page, "q"), ["100", "999", 0.5]);
  await visti(page);
  await campo.blur();
  assert.deepEqual(await stato(page, "q"), ["200", "200", 1]);
  assert.deepEqual(await visti(page), ["input q-c 200", "change q-c 200"]); // l'app risente il numero buono
  for (const [scritto, atteso] of [["-7", "0"], ["42", "40"], ["43", "45"]]) {
    await campo.fill(scritto);
    await campo.blur();
    assert.equal((await stato(page, "q"))[1], atteso, scritto);
  }
  await campo.fill("");
  await campo.blur();
  assert.deepEqual(await stato(page, "q"), ["45", "45", 0.225]);
  await page.locator("#m-c").fill("7.3");
  await page.locator("#m-c").blur();
  assert.deepEqual(await stato(page, "m"), ["7.5", "7.5", 0.375]);
  await contesto.close();
});

const due = async (page, id = "q") => (await stato(page, id)).slice(0, 2);
const inputVisti = async (page) => (await visti(page)).filter((v) => /^(input|submit) /.test(v));

test("Invio che correggerebbe lo scritto corregge e basta, con un «input» solo; il secondo Invio invia", async () => {
  for (const [w, su, scritto, atteso] of [[1440, "campo", "43", "45"], [390, "campo", "999", "200"], [1440, "slider", "43", "45"], [1440, "slider", "999", "200"], [1440, "campo", "", "40"], [390, "slider", "", "40"]]) {
    const { page, contesto } = await banco(misure(w), `<form id="f">${riga("q", { su })}<button class="btn">Invia</button></form>`);
    const campo = page.locator("#q-c"), nota = `${w} ${su} «${scritto}»`;
    await campo.fill(scritto);
    await visti(page);
    const tutti = [], premi = async (tasto) => { await campo.press(tasto); const v = await visti(page); tutti.push(...v); return v.filter((x) => !x.startsWith("change")); };
    assert.deepEqual(await premi("Enter"), [`input q-c ${atteso}`], nota);
    assert.deepEqual(await due(page), [atteso, atteso], nota);
    assert.deepEqual(await premi("Enter"), [`submit q=${atteso}`], nota);
    assert.deepEqual(await premi("Tab"), [], nota);
    // un «change» solo, e nessuno se si è tornati al numero di prima
    assert.deepEqual(tutti.filter((x) => x.startsWith("change")), atteso === "40" ? [] : [`change q-c ${atteso}`], nota);
    await contesto.close();
  }
});

test("Invio con un numero buono invia subito; tenuto giù non invia la correzione; senza modulo corregge come prima", async () => {
  const { page, contesto } = await banco();
  const campo = page.locator("#q-c");
  await campo.fill("100");
  await visti(page);
  await campo.press("Enter");
  assert.deepEqual((await visti(page)).filter((v) => v.startsWith("submit")), ["submit q=100&m=7.5"]);
  await campo.fill("43");
  await visti(page);
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter"); // ripetizione del tasto tenuto giù
  await page.keyboard.up("Enter");
  assert.deepEqual(await inputVisti(page), ["input q-c 45"]);
  await contesto.close();
  const sciolto = await banco(misure(1440), riga("q"));
  await sciolto.page.locator("#q-c").fill("43");
  await visti(sciolto.page);
  await sciolto.page.locator("#q-c").press("Enter");
  assert.deepEqual(await due(sciolto.page), ["45", "45"]);
  assert.deepEqual(await visti(sciolto.page), ["input q-c 45", "change q-c 45"]);
  await sciolto.contesto.close();
});

test("limiti cambiati mentre si sta nel campo: uscendo si riallinea anche senza «change», e Invio prima corregge", async () => {
  for (const su of ["campo", "slider"]) {
    const stretto = async () => {
      const r = await banco(misure(1440), `<form id="f">${riga("q", { su })}<button class="btn">Invia</button></form>`);
      await r.page.locator("#q-c").click();
      await cambia(r.page, () => { for (const k of ["s", "c"]) document.getElementById("q-" + k).max = "30"; });
      assert.equal((await due(r.page))[1], "40", `${su}: nel campo non si riscrive`);
      return r;
    };
    let r = await stretto();
    await r.page.keyboard.press("Tab");
    assert.deepEqual(await due(r.page), ["30", "30"], `${su} Tab`);
    await r.contesto.close();
    r = await stretto(); // svuotato: il «change» rimette il 40 di prima, che non ci sta più
    await r.page.keyboard.press("Control+a");
    await r.page.keyboard.press("Delete");
    await visti(r.page);
    await r.page.keyboard.press("Tab");
    assert.deepEqual(await due(r.page), ["30", "30"], `${su} vuoto`);
    assert.deepEqual(await inputVisti(r.page), ["input q-c 30"], `${su} vuoto`);
    await r.contesto.close();
    r = await stretto();
    await visti(r.page);
    await r.page.keyboard.press("Enter");
    assert.deepEqual(await due(r.page), ["30", "30"], `${su} Invio`);
    assert.deepEqual(await inputVisti(r.page), [], `${su} Invio`);
    await r.page.keyboard.press("Enter");
    assert.deepEqual(await inputVisti(r.page), ["submit q=30"], `${su} secondo Invio`);
    await r.contesto.close();
  }
});

test("«pageshow» e «value» cambiato col fuoco nel campo: uscendo si riallinea", async () => {
  for (const [nota, muovi, atteso] of [
    ["pageshow", () => { document.getElementById("q-s").value = 60; dispatchEvent(new PageTransitionEvent("pageshow")); }, "60"],
    ["value", () => { const c = document.getElementById("q-c"); c.value = c.value; for (const k of ["s", "c"]) document.getElementById("q-" + k).setAttribute("value", "50"); }, "50"],
  ]) {
    const { page, contesto } = await banco(misure(1440), riga("q", { su: "slider" }));
    await page.locator("#q-c").click();
    await cambia(page, muovi);
    assert.equal((await due(page))[1], "40", `${nota}: nel campo non si riscrive`);
    await page.keyboard.press("Tab");
    assert.deepEqual(await due(page), [atteso, atteso], nota);
    await contesto.close();
  }
});

test("un valore salvato fuori passo resta, entrando e uscendo senza scrivere", async () => {
  const { page, contesto } = await banco(misure(1440), `<form id="f">${riga("q", { val: 42 })}<button class="btn">Invia</button></form>`);
  await page.locator("#q-c").click();
  await cambia(page, () => dispatchEvent(new PageTransitionEvent("pageshow")));
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.deepEqual(await due(page), ["40", "42"]);
  await contesto.close();
});

test("l'app che scrive un valore e lancia «change», sul campo o sullo slider, ha i due comandi uguali e corretti", async () => {
  for (const su of ["campo", "slider"]) for (const k of ["c", "s"]) for (const [v, atteso] of [[43, "45"], [45, "45"]]) {
    const { page, contesto } = await banco(misure(1440), riga("q", { su }));
    await page.evaluate(([k, v]) => { const el = document.getElementById("q-" + k); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }, [k, v]);
    assert.deepEqual(await stato(page, "q"), [atteso, atteso, 0.225], `${su} ${k} ${v}`);
    await contesto.close();
  }
});

test("reset del modulo rimette tutti e due e la traccia; un reset annullato dall'app no", async () => {
  const { page, contesto } = await banco();
  await page.locator("#q-c").fill("120");
  await page.locator("#sola").fill("320");
  await page.evaluate(() => f.addEventListener("reset", (e) => e.preventDefault(), { once: true }));
  await page.locator("#rimetti").click();
  await page.waitForTimeout(50);
  assert.deepEqual(await stato(page, "q"), ["120", "120", 0.6]);
  await page.locator("#rimetti").click();
  await page.waitForTimeout(50);
  assert.deepEqual(await stato(page, "q"), ["40", "40", 0.2]);
  assert.deepEqual(await stato(page, "sola"), ["160", null, 0.333]);
  await contesto.close();
});

test("nati dopo, limiti cambiati dall'app, valore cambiato da script con «input»", async () => {
  const { page, contesto, errori } = await banco();
  await page.evaluate((h) => document.querySelector("main").insertAdjacentHTML("beforeend", h), `<div>${riga("n", { val: 50, max: 100 })}</div><input type="range" class="slider" id="nuova" value="25" aria-label="Nuova">`);
  await page.waitForTimeout(50);
  assert.deepEqual(await stato(page, "n"), ["50", "50", 0.5]);
  assert.deepEqual(await stato(page, "nuova"), ["25", null, 0.25]);
  await page.evaluate(() => document.getElementById("n-s").max = "200");
  await page.waitForTimeout(50);
  assert.deepEqual(await stato(page, "n"), ["50", "50", 0.25]);
  await page.evaluate(() => document.getElementById("n-s").max = "20");
  await page.waitForTimeout(50);
  assert.deepEqual(await stato(page, "n"), ["20", "20", 1]);
  await page.evaluate(() => { const s = document.getElementById("q-s"); s.value = 60; s.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.deepEqual(await stato(page, "q"), ["60", "60", 0.3]);
  await page.evaluate(() => { const c = document.getElementById("q-c"); c.value = 80; c.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.deepEqual(await stato(page, "q"), ["80", "80", 0.4]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("si comincia da quello dei due che ha il name", async () => {
  const { page, contesto } = await banco(misure(1440), riga("a", { val: 30, campo: 90 }) + riga("b", { val: 30, campo: 90, su: "slider" }));
  await page.waitForTimeout(50);
  assert.deepEqual((await stato(page, "a")).slice(0, 2), ["90", "90"]);
  assert.deepEqual((await stato(page, "b")).slice(0, 2), ["30", "30"]);
  await contesto.close();
});

test("col dito lo slider è alto 44 e toccandolo si va lì; spento non si muove", async () => {
  const { page, contesto } = await banco(misure(390), `<div style="padding:var(--spazio-4)">${riga("q")}${riga("z", { spento: "disabled" })}</div>`);
  const b = await page.locator("#q-s").boundingBox();
  assert.ok(b.height >= 43.9, `${b.height}`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  assert.deepEqual(await stato(page, "q"), ["100", "100", 0.5]);
  const z = await page.locator("#z-s").boundingBox();
  await page.touchscreen.tap(z.x + z.width - 4, z.y + z.height / 2);
  assert.deepEqual((await stato(page, "z")).slice(0, 2), ["40", "40"]);
  await contesto.close();
});

// il colore di un punto della traccia, a frazione x della larghezza: la traccia sta a metà altezza
async function colore(page, sel, x) {
  const foto = (await page.locator(sel).screenshot()).toString("base64");
  return page.evaluate(async ([dati, x]) => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64," + dati)).blob());
    const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
    c.drawImage(img, 0, 0);
    return Array.from(c.getImageData(Math.round(img.width * x), Math.floor(img.height / 2), 1, 1).data.slice(0, 3)).join();
  }, [foto, x]);
}

test("la parte percorsa è scura, il resto chiaro; senza script non c'è riempimento e i due comandi si usano lo stesso", async () => {
  for (const js of [true, false]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { javaScriptEnabled: js }));
    // «foto»: 160 fra 80 e 320, un terzo
    const [prima, dopo] = [await colore(page, "#foto", .1), await colore(page, "#foto", .7)];
    assert.equal(dopo, "138,136,128", `${js}`);
    assert.equal(prima, js ? "28,27,25" : "138,136,128", `${js}`);
    await page.locator("#larghezza").fill("100");
    assert.equal(await page.locator("#larghezza").inputValue(), "100");
    await page.locator("#foto").focus();
    await page.keyboard.press("End");
    assert.equal(await page.locator("#foto").inputValue(), "320");
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("colori forzati: traccia, parte percorsa e pomello si distinguono dal fondo", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { forcedColors: "active" }));
  const [prima, dopo, fondo] = [await colore(page, "#foto", .1), await colore(page, "#foto", .7), await colore(page, "#foto", .333)];
  assert.notEqual(prima, dopo);
  assert.equal(fondo, prima); // il pomello è pieno
  await contesto.close();
});

test("l'app cambia l'attributo «value» di tutti e due: comanda chi ha il name, in qualunque ordine", async () => {
  for (const su of ["campo", "slider"]) for (const ordine of [["s", "c"], ["c", "s"]]) {
    const { page, contesto } = await banco(misure(1440), riga("q", { su }));
    await cambia(page, (o) => { for (const k of o) document.getElementById("q-" + k).setAttribute("value", "50"); }, ordine);
    assert.deepEqual(await stato(page, "q"), ["50", "50", 0.25], `${su} ${ordine}`);
    await contesto.close();
  }
});

test("un valore salvato nel campo non cambia da solo, né all'avvio né nei pezzi nati dopo; lo corregge chi tocca un comando", async () => {
  const salvati = riga("a", { val: 42 }) + riga("b", { val: "" });
  const { page, contesto } = await banco(misure(1440), salvati);
  await page.waitForTimeout(50);
  await cambia(page, (h) => document.querySelector("main").insertAdjacentHTML("beforeend", h), riga("n", { val: 40, campo: 43 }) + riga("v", { val: 40, campo: "" }));
  for (const [id, campo, posto] of [["a", "42", "40"], ["b", "", "100"], ["n", "43", "45"], ["v", "", "40"]]) {
    assert.deepEqual((await stato(page, id)).slice(0, 2), [posto, campo], id);
  }
  await page.locator("#a-s").focus();
  await page.keyboard.press("ArrowRight");
  assert.deepEqual((await stato(page, "a")).slice(0, 2), ["45", "45"]);
  await page.locator("#n-c").fill("47");
  await page.locator("#n-c").blur();
  assert.deepEqual((await stato(page, "n")).slice(0, 2), ["45", "45"]);
  await contesto.close();
});

test("il campo col fuoco non si riscrive per «pageshow», limiti cambiati o pezzi spostati: ci pensa il «change»", async () => {
  for (const su of ["campo", "slider"]) {
    const { page, contesto } = await banco(misure(1440), riga("q", { min: 10, su }));
    await page.locator("#q-c").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("1"); // sta per scrivere 150
    await cambia(page, () => dispatchEvent(new PageTransitionEvent("pageshow")));
    assert.equal((await stato(page, "q"))[1], "1", `pageshow ${su}`);
    await cambia(page, () => { document.getElementById("q-s").max = "300"; });
    assert.equal((await stato(page, "q"))[1], "1", `max ${su}`);
    await cambia(page, () => document.querySelector("main").append(document.createElement("div")));
    await cambia(page, () => document.querySelector("main").lastChild.append(document.getElementById("q-s").cloneNode()));
    assert.equal((await stato(page, "q"))[1], "1", `aggiunti ${su}`);
    await page.keyboard.type("50");
    await page.keyboard.press("Tab");
    assert.deepEqual((await stato(page, "q")).slice(0, 2), ["150", "150"], su);
    await contesto.close();
  }
});

test("campo svuotato o numero a metà, e lasciato: torna com'era entrandoci, e lo slider con lui", async () => {
  for (const [su, val] of [["campo", 40], ["slider", 40], ["campo", 42]]) {
    const { page, contesto } = await banco(misure(1440), `<form id="f">${riga("q", { val, su })}</form>`);
    await page.waitForTimeout(50);
    const campo = page.locator("#q-c"), era = [String(val === 42 ? 40 : val), String(val)];
    const lascia = async (tasti, atteso, nota) => {
      await campo.focus();
      await page.keyboard.press("End");
      for (const t of tasti) await page.keyboard.press(t);
      await page.keyboard.press("Tab");
      assert.deepEqual((await stato(page, "q")).slice(0, 2), atteso, `${su} ${val} ${nota}`);
    };
    await lascia(["Backspace", "Backspace"], era, "due Backspace");
    await lascia(["Control+a", "-"], era, "solo il meno");
    // dopo un numero buono (Invio), il vuoto torna a quello
    await lascia(["Control+a", "1", "0", "0", "Enter", "Control+a", "Delete", "Enter"], ["100", "100"], "dopo Invio");
    // l'app rimette il modulo mentre il campo ha il fuoco: si torna al valore rimesso
    await campo.focus();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("120");
    await page.keyboard.press("Enter");
    await cambia(page, () => f.reset());
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Tab");
    assert.deepEqual((await stato(page, "q")).slice(0, 2), era, `${su} ${val} reset`);
    await contesto.close();
  }
});

test("l'app che ascolta «input» trova già tutto a posto", async () => {
  const { page, contesto } = await banco();
  await page.evaluate(() => {
    window.letti = [];
    const [s, c] = [document.getElementById("q-s"), document.getElementById("q-c")];
    for (const el of [s, c]) el.addEventListener("input", () => letti.push([s.value, c.value, +s.style.getPropertyValue("--p")]));
  });
  await page.locator("#q-s").focus();
  await page.keyboard.press("ArrowRight");
  await page.locator("#q-c").fill("100");
  assert.deepEqual(await page.evaluate(() => letti), [["45", "45", 0.225], ["100", "100", 0.5]]);
  await contesto.close();
});

test("con Indietro il browser rimette il campo e lo slider lo segue", async () => {
  const html = `<!doctype html><html lang="it"><title>x</title><script src="/pindot/pindot.js" defer></script><body><form>${riga("q").replace('type="range"', 'type="range" autocomplete="off"')}</form>`;
  const contesto = await amb.browser.newContext();
  const page = await contesto.newPage();
  await page.route("**/indietro.html", (r) => r.fulfill({ contentType: "text/html", body: html }));
  await page.goto(amb.url("indietro.html"));
  await page.locator("#q-c").fill("120");
  await page.goto(amb.url("campionario/pezzi/slider.html"));
  await page.goBack();
  await page.waitForTimeout(100);
  assert.deepEqual(await stato(page, "q"), ["120", "120", 0.6]);
  await contesto.close();
});

test("con data-errori: lo slider che scrive un valore buono nel campo ne toglie l'errore, senza altri «input»", async () => {
  for (const [w, su] of [[1440, "campo"], [390, "campo"], [1440, "slider"]]) {
    const pezzo = riga("q", { su, campo: "" }).replace('type="number"', 'type="number" required');
    const { page, contesto } = await banco(misure(w), `<form data-errori="Non inviato" method="dialog"><div class="fld">${pezzo}</div><button class="btn" id="invia">Invia</button></form>`);
    const errori = () => page.evaluate(() => [document.getElementById("q-c").getAttribute("aria-invalid"), document.querySelectorAll(".fld .err:not(:empty,[hidden]),.err.blocco").length]);
    await page.waitForTimeout(50);
    await page.evaluate(() => { document.getElementById("q-c").value = ""; }); // con il name sullo slider all'avvio si riempie
    await page.locator("#invia").click();
    await page.locator(".err.blocco").waitFor();
    assert.deepEqual(await errori(), ["true", 2]);
    await visti(page);
    if (w < 760) {
      const b = await page.locator("#q-s").boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    } else {
      await page.locator("#q-s").focus();
      await page.keyboard.press("ArrowRight");
    }
    await page.waitForTimeout(100);
    assert.deepEqual(await errori(), [null, 0], `${w} ${su}`);
    assert.deepEqual((await visti(page)).filter((v) => !v.includes(" q-s ")), [], `${w} ${su}: nessun evento sul campo`);
    await contesto.close();
  }
});

test("requestSubmit dell'app col fuoco nel campo: parte il numero corretto", async () => {
  for (const [w, scritto, atteso] of [[1440, "43", "45"], [390, "", "40"]]) {
    const { page, contesto } = await banco(misure(w), `<form id="f" novalidate>${riga("q")}</form>`);
    await page.locator("#q-c").fill(scritto);
    await visti(page);
    await cambia(page, () => f.requestSubmit());
    assert.deepEqual(await inputVisti(page), [`input q-c ${atteso}`, `submit q=${atteso}`], `${w} «${scritto}»`);
    assert.deepEqual(await due(page), [atteso, atteso], `${w} «${scritto}»`);
    await contesto.close();
  }
});

test("«autofocus» prima dello script: un numero a metà, poi cancellato, torna com'era", async () => {
  const html = `<!doctype html><html lang="it"><title>x</title><script src="/pindot/pindot.js" defer></script><body><form>${riga("q").replace('class="inp"', 'class="inp" autofocus')}</form>`;
  const contesto = await amb.browser.newContext();
  const page = await contesto.newPage();
  await page.route("**/fuoco.html", (r) => r.fulfill({ contentType: "text/html", body: html }));
  await page.goto(amb.url("fuoco.html"));
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.activeElement.id), "q-c");
  for (const t of ["End", "Backspace", "Backspace", "Tab"]) await page.keyboard.press(t);
  assert.deepEqual(await due(page), ["40", "40"]);
  await contesto.close();
});

test("un valore salvato e mai toccato si riscrive solo se i limiti nuovi muovono lo slider", async () => {
  for (const [nota, attributo, valore, atteso] of [
    ["max riscritto uguale", "max", "200", ["40", "42"]], ["max più largo", "max", "300", ["40", "42"]],
    ["passo che non muove", "step", "10", ["40", "42"]], ["max più stretto", "max", "30", ["30", "30"]],
  ]) {
    const { page, contesto } = await banco(misure(1440), riga("q", { val: 42 }));
    await page.waitForTimeout(50);
    await cambia(page, ([a, v]) => document.getElementById("q-s").setAttribute(a, v), [attributo, valore]);
    assert.deepEqual(await due(page), atteso, nota);
    await contesto.close();
  }
});

test("reset con il campo salvato vuoto: lo slider torna al suo valore", async () => {
  const { page, contesto } = await banco(misure(1440), `<form id="f">${riga("q", { campo: "" })}<button type="reset" class="btn" id="rimetti">Rimetti</button></form>`);
  await page.locator("#q-s").focus();
  await page.keyboard.press("ArrowRight");
  await page.locator("#rimetti").click();
  await page.waitForTimeout(50);
  assert.deepEqual(await due(page), ["40", ""]);
  await contesto.close();
});

// meno e più, nella stessa riga
const passo = (id, n, altro = "") => `<button type="button" class="btn ib nudo" id="${id}${n < 0 ? "-meno" : "-piu"}" data-passo="${n}" aria-label="${n < 0 ? "Riduci" : "Aumenta"}" hidden ${altro}><svg class="ic ic-media" aria-hidden="true"><use href="/pindot/icone.svg#${n < 0 ? "minus" : "plus"}"/></svg></button>`;
const conPassi = (id, o = {}, n = 1) => riga(id, o)
  .replace('<input type="range"', passo(id, -n, o.spento) + '<input type="range"')
  .replace('<div class="fld-u">', passo(id, n, o.spento) + '<div class="fld-u">');

test("meno e più: col mouse e col dito muovono slider e campo, e all'app arrivano un «input» e un «change»; al limite niente", async () => {
  for (const w of [1440, 390]) {
    const { page, contesto, errori } = await banco(misure(w), `<form id="f">${conPassi("q", { val: 185 }, 2)}</form>`);
    const premi = async (quale) => {
      await (w < 760 ? page.locator(quale).tap() : page.locator(quale).click());
      return visti(page);
    };
    assert.deepEqual(await premi("#q-piu"), ["input q-s 195", "change q-s 195"], `${w}`);
    assert.deepEqual(await stato(page, "q"), ["195", "195", 0.975]);
    assert.deepEqual(await premi("#q-piu"), ["input q-s 200", "change q-s 200"], `${w}`);
    assert.deepEqual(await premi("#q-piu"), [], `${w}: al limite`);
    assert.deepEqual(await premi("#q-meno"), ["input q-s 190", "change q-s 190"], `${w}`);
    assert.deepEqual(await due(page), ["190", "190"], `${w}`);
    await page.locator("#q-s").evaluate((s) => { s.value = 0; });
    assert.deepEqual(await premi("#q-meno"), [], `${w}: al limite`);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("meno e più: decimali, da solo senza campo, passo «any», e dopo un numero scritto e non ancora corretto", async () => {
  const sola = `<div class="slider-riga">${passo("z", -5)}<input type="range" class="slider" id="z-s" min="25" max="200" value="100" aria-label="Zoom">${passo("z", 5)}</div>`;
  const libera = `<div class="slider-riga">${passo("a", -1)}<input type="range" class="slider" id="a-s" max="10" step="any" value="2.5" aria-label="A">${passo("a", 1)}</div>`;
  const { page, contesto, errori } = await banco(misure(1440), conPassi("m", { val: 7.5, max: 20, step: 0.5 }) + sola + libera + conPassi("q"));
  await page.locator("#m-piu").click();
  await page.locator("#m-piu").click();
  assert.deepEqual(await due(page, "m"), ["8.5", "8.5"]);
  await page.locator("#z-meno").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  assert.deepEqual(await stato(page, "z"), ["90", null, 0.371]);
  await page.locator("#a-piu").click();
  await page.locator("#m-meno").focus();
  for (let i = 0; i < 3; i++) await page.keyboard.down("Enter"); // tenuto giù: un passo solo
  await page.keyboard.up("Enter");
  assert.deepEqual(await due(page, "m"), ["8", "8"]);
  assert.equal((await stato(page, "a"))[0], "3.5");
  await page.locator("#q-c").fill("43");
  await visti(page);
  await page.locator("#q-piu").click();
  assert.deepEqual(await due(page), ["50", "50"]);
  assert.deepEqual(await visti(page), ["input q-c 45", "change q-c 45", "input q-s 50", "change q-s 50"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("meno e più: spenti, o con lo slider spento, o fermati dall'app, non fanno niente", async () => {
  const soloSlider = conPassi("q").replace('aria-label="q"', 'aria-label="q" disabled');
  const { page, contesto } = await banco(misure(1440), soloSlider + conPassi("z", { spento: "disabled" }) + conPassi("p"));
  await page.locator("#q-piu").click();
  await page.locator("#z-piu").click({ force: true });
  await page.evaluate(() => document.getElementById("p-piu").addEventListener("click", (e) => e.preventDefault()));
  await page.locator("#p-piu").click();
  assert.deepEqual(await visti(page), []);
  for (const id of ["q", "z", "p"]) assert.deepEqual(await due(page, id), ["40", "40"], id);
  await contesto.close();
});

test("meno e più: nascosti senza script, mostrati dallo script anche se aggiunti dopo; con data-errori tolgono l'errore", async () => {
  const html = `<!doctype html><html lang="it"><title>x</title><link rel="stylesheet" href="/pindot/tema.css"><link rel="stylesheet" href="/pindot/pindot.css"><script src="/pindot/pindot.js" defer></script><body>${conPassi("q")}${riga("s")}`;
  for (const js of [false, true]) {
    const contesto = await amb.browser.newContext({ javaScriptEnabled: js });
    const page = await contesto.newPage();
    await page.route("**/passi.html", (r) => r.fulfill({ contentType: "text/html", body: html }));
    await page.goto(amb.url("passi.html"));
    assert.equal(await page.locator("#q-piu").isVisible(), js, `${js}`);
    // senza script la riga è quella di una riga senza pulsanti
    const posti = (id) => page.evaluate((id) => [id + "-s", id + "-c"].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x, r.width]; }), id);
    if (!js) assert.deepEqual(await posti("q"), await posti("s"));
    await contesto.close();
  }
  const { page, contesto, errori } = await banco(misure(390), `<form data-errori="Non inviato" method="dialog"><div class="fld">${riga("q", { campo: "" }).replace('type="number"', 'type="number" required')}</div><button class="btn" id="invia">Invia</button></form>`);
  await page.waitForTimeout(50);
  await page.evaluate(() => { document.getElementById("q-c").value = ""; });
  // prima un pulsante solo in una riga che c'è già, poi una riga intera
  await cambia(page, (b) => document.getElementById("q-s").insertAdjacentHTML("afterend", b), passo("q", 1));
  await cambia(page, (h) => document.querySelector("main").insertAdjacentHTML("beforeend", h), `<div>${conPassi("n")}</div>`);
  for (const id of ["#q-piu", "#n-meno", "#n-piu"]) assert.ok(await page.locator(id).isVisible(), id);
  await page.locator("#invia").tap();
  await page.locator(".err.blocco").waitFor();
  await page.locator("#q-piu").tap();
  await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => [document.getElementById("q-c").getAttribute("aria-invalid"), document.querySelectorAll(".fld .err:not(:empty,[hidden]),.err.blocco").length]), [null, 0]);
  await page.locator("#n-piu").tap();
  assert.deepEqual(await due(page, "n"), ["45", "45"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("meno e più in riga: il campo scende sotto a destra quando la corsia non ci sta, bersagli da 44 col dito", async () => {
  for (const [w, stile, hash, sotto] of [[1440, "", "", false], [390, "", "", true], [320, "", "", true], [320, "", "#grande", true], [1440, "width:var(--larghezza-pannello)", "#compatta", true]]) {
    const { page, contesto } = await banco(misure(w), "");
    await cambia(page, ([h, stile, hash]) => {
      if (hash) document.documentElement.classList.add(hash.slice(1));
      document.querySelector("main").innerHTML = `<div style="padding:var(--spazio-4);${stile}">${h}</div>`;
    }, [conPassi("q") + riga("s"), stile, hash]);
    const m = await page.evaluate(() => Object.fromEntries(["q-meno", "q-s", "q-piu", "q-c"].map((i) => {
      const el = document.getElementById(i), r = (i === "q-c" ? el.parentElement : el).getBoundingClientRect();
      return [i, { x: r.x, y: r.y + r.height / 2, w: r.width, h: r.height, fine: r.right }];
    }).concat([["riga", { fine: document.querySelector(".slider-riga").getBoundingClientRect().right }], ["tocco", { w: getComputedStyle(document.getElementById("q-piu")).touchAction }]])));
    const nota = `${w} ${hash} ${stile} ${JSON.stringify(m)}`;
    for (const i of ["q-s", "q-piu"]) assert.ok(Math.abs(m[i].y - m["q-meno"].y) < 1, nota);
    assert.ok(m["q-meno"].x < m["q-s"].x && m["q-s"].x < m["q-piu"].x, nota);
    assert.equal(m["q-c"].y > m["q-meno"].y + 1, sotto, nota);
    assert.ok(Math.abs(m["q-c"].fine - m.riga.fine) < 1, nota);
    assert.ok(m["q-s"].w >= 100, nota);
    if (w < 760) for (const i of ["q-meno", "q-piu", "q-s"]) assert.ok(m[i].h >= 43.9 && m[i].w >= 43.9, nota);
    assert.equal(m.tocco.w, "manipulation");
    await contesto.close();
  }
});

// ---------- fasce di stato ----------
const COLORI = { verde: [71, 147, 90], arancio: [180, 108, 54], rosso: [179, 38, 30], bianco: [255, 255, 255] };
const fasce = (id, uno, due, { cls = "", val = 0, altro = "" } = {}) =>
  `<input type="range" class="slider fasce ${cls}" id="${id}" min="0" max="100" value="${val}" style="--fascia-1:${uno}${due === "" ? "" : `;--fascia-2:${due}`}" aria-label="${id}" ${altro}>`;
const scatola = (h, largo = 300) => `<div style="width:${largo}px;padding:16px;background:#fff">${h}</div>`;

// i pixel di una riga dello slider (a dy px dal centro), a 2x; x è in px CSS dal bordo sinistro
async function pixel(page, sel, dy = 0) {
  const foto = (await page.locator(sel).screenshot()).toString("base64");
  return page.evaluate(async ([dati, dy]) => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64," + dati)).blob());
    const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, Math.floor(img.height / 2) + dy * 2, img.width, 1).data;
    return Array.from({ length: img.width }, (_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  }, [foto, dy]);
}
const chi = (p, scarto = 12) => Object.keys(COLORI).find((n) => COLORI[n].every((v, i) => Math.abs(v - p[i]) <= scarto)) || "misto";
// i tratti di colore pieno da sinistra, col loro inizio e fine in px CSS; il mezzo pixel sfumato non conta
function tratti(riga) {
  const out = [];
  riga.forEach((p, i) => {
    const n = chi(p);
    if (n === "misto") return;
    const u = out[out.length - 1];
    if (u && u.n === n) u.a = (i + 1) / 2; else out.push({ n, da: i / 2, a: (i + 1) / 2 });
  });
  return out;
}
const nomi = (t) => t.map((x) => x.n).join(" ");
const centroStacchi = (t) => t.filter((x, i) => x.n === "bianco" && i && i < t.length - 1).map((x) => (x.da + x.a) / 2);
// il centro del pomello visto: il suo contorno, sopra la corsia
async function centroPomello(page, sel) {
  const scuri = (await pixel(page, sel, -7)).map((p, i) => [p[0], i]).filter(([v]) => v < 200).map(([, i]) => i);
  return (scuri[0] + scuri[scuri.length - 1] + 1) / 4;
}
const metti = (page, sel, v) => page.locator(sel).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, v);

test("fasce: ogni confine cade dove sta il centro del pomello a quel valore, anche in «compatta», al dito, col campo e cambiando le soglie", async () => {
  for (const [w, radice] of [[1440, ""], [1440, "compatta"], [390, ""]]) {
    const col = `<div class="slider-riga">${fasce("b", .6, .85)}<input class="inp" type="number" min="0" max="100" value="0" aria-label="b" name="b"></div>`;
    const { page, contesto, errori } = await banco(misure(w, { deviceScaleFactor: 2 }), scatola(fasce("a", .25, .5)) + scatola(col, 340));
    await page.evaluate((c) => { if (c) document.documentElement.classList.add(c); }, radice);
    for (const [sel, soglie] of [["#a", [.25, .5]], ["#b", [.6, .85]], ["#a", [.1, .9]]]) {
      await page.locator(sel).evaluate((e, [u, d]) => { e.style.setProperty("--fascia-1", u); e.style.setProperty("--fascia-2", d); }, soglie);
      await metti(page, sel, 100);
      const primo = centroStacchi(tratti(await pixel(page, sel)))[0];
      await metti(page, sel, 0);
      const t = tratti(await pixel(page, sel));
      const stacchi = centroStacchi(t).slice(-2); // a sinistra c'è il pomello
      const visti = [primo, stacchi[1]];
      for (let i = 0; i < 2; i++) {
        await metti(page, sel, soglie[i] * 100);
        const c = await centroPomello(page, sel);
        assert.ok(Math.abs(c - visti[i]) <= 1, `${w} ${radice} ${sel} soglia ${soglie[i]}: confine a ${visti[i]}, pomello a ${c}`);
      }
      // stacco di 2 px
      await metti(page, sel, 0);
      for (const s of tratti(await pixel(page, sel)).filter((x, i, l) => x.n === "bianco" && i > 1 && i < l.length - 1)) assert.ok(s.a - s.da >= 1 && s.a - s.da <= 2.5, `stacco ${s.a - s.da}`);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("fasce: verde, arancio, rosso, al contrario l'inverso; soglie a 0, a 1, fuori, uguali o rovesciate senza resti ai bordi; niente parte percorsa", async () => {
  const casi = [
    ["normale", .3, .6, "verde bianco arancio bianco rosso"],
    ["contrario", .3, .6, "rosso bianco arancio bianco verde", "al-contrario"],
    ["zero", 0, .6, "arancio bianco rosso"],
    ["uno", .4, 1, "verde bianco arancio"],
    ["tutto-verde", 1, 1, "verde"],
    ["tutto-rosso", 0, 0, "rosso"],
    ["tutto-arancio", -.3, 1.4, "arancio"],
    ["oltre", 1.4, -.3, "verde"],
    ["sotto", -.3, -.3, "rosso"],
    ["uguali", .5, .5, "verde bianco rosso"],
    ["rovesciate", .7, .2, "verde bianco rosso"],
    ["senza-seconda", .5, "", "verde bianco arancio"],
  ];
  for (const js of [true, false]) {
    // il pomello nascosto: si guarda la sola corsia, bordi compresi
    const html = casi.map(([id, u, d, , cls]) => scatola(fasce(id, u, d, { cls, val: 50 }))).join("") + "<style>.slider::-webkit-slider-thumb{visibility:hidden}</style>";
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { deviceScaleFactor: 2, javaScriptEnabled: js }));
    await page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, html);
    for (const [id, , , atteso] of casi) {
      // oltre il quarto pixel: le punte tonde sfumano nel bianco
      const riga = (await pixel(page, "#" + id)).slice(4, -4);
      assert.equal(nomi(tratti(riga)), atteso, `${js} ${id}`);
      for (const i of [0, riga.length - 1]) assert.notEqual(chi(riga[i]), "bianco", `${js} ${id}: resto di stacco al bordo`);
    }
    await contesto.close();
  }
});

test("fasce: 3:1 col bianco, stacchi e pomello anche spente; in stampa restano; in colori forzati restano le tacche e il pomello", async (t) => {
  const html = scatola(fasce("a", .33, .66) + fasce("s", .33, .66, { altro: "disabled" }));
  const { page, contesto } = await banco(misure(1440, { deviceScaleFactor: 2 }), html);
  const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((s, k, i) => { const v = c[i] / 255; return s + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
  for (const n of ["verde", "arancio", "rosso"]) {
    const r = 1.05 / (luce(COLORI[n]) + 0.05);
    t.diagnostic(`${n} sul bianco: ${r.toFixed(2)}`);
    assert.ok(r >= 3, n);
  }
  assert.equal(nomi(tratti((await pixel(page, "#a")).slice(60, -4))), "verde bianco arancio bianco rosso");
  assert.equal(await page.locator("#s").evaluate((e) => getComputedStyle(e).opacity), "0.4");
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator("#a").evaluate((e) => getComputedStyle(e).printColorAdjust), "exact");
  await contesto.close();
  const f = await banco(misure(1440, { deviceScaleFactor: 2, forcedColors: "active" }), scatola(fasce("a", .33, .66)) + scatola(fasce("b", 0, 1)));
  const scure = async (sel) => (await pixel(f.page, sel)).slice(60, -6).map((p) => p[0] < 100);
  const gruppi = (l) => l.filter((v, i) => v && !l[i - 1]).length;
  assert.equal(gruppi(await scure("#a")), 2, "due tacche");
  assert.equal(gruppi(await scure("#b")), 0, "senza soglie dentro la corsa, nessuna tacca");
  assert.ok((await pixel(f.page, "#a"))[20][0] < 100, "il pomello è pieno");
  await f.contesto.close();
});

test("fasce nel campionario: la parola segue il valore dallo slider e dal campo, con le soglie dello stile", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  const s = page.locator('[aria-describedby="ingr-stato"]'), parola = page.locator("#ingr-stato");
  await s.focus();
  await page.keyboard.press("End");
  assert.equal(await parola.textContent(), "Foto sgranata");
  await page.locator("#ingr").fill("160");
  assert.equal(await parola.textContent(), "Qualità ridotta");
  await page.keyboard.press("Tab");
  await s.evaluate((e) => e.style.setProperty("--fascia-1", ".5"));
  await s.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await parola.textContent(), "Qualità buona");
  await page.locator("#ris").fill("120");
  assert.equal(await page.locator("#ris-stato").textContent(), "Risoluzione insufficiente");
  assert.deepEqual(errori, []);
  await contesto.close();
});
