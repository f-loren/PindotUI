// Finestra: apertura, forma, testo scritto, tocco fuori, fuoco, contenuto alto, tastiera del telefono.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, dito, esamina, senzaConteggio } = require("./aiuto");
const { chromium } = require(process.env.PW || "playwright");

const PAGINA = "campionario/pezzi/finestra.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const bottone = (id, testo = id, altro = "") => `<button type="button" class="btn" id="apri-${id}" data-foglio="${id}" command="show-modal" commandfor="${id}" ${altro}>${testo}</button>`;
const annulla = (id) => `<button type="button" class="btn" data-chiudi command="close" commandfor="${id}">Annulla</button>`;
const campo = (id, altro = "") => `<div class="fld"><label class="fld-l" for="${id}">Campo ${id}</label><input class="inp" id="${id}" name="${id}" ${altro}></div>`;
function foglio(id, corpo, { piede = annulla(id) + '<button type="submit" class="btn pri">Salva</button>', modulo = 'method="dialog"', classe = "foglio", altro = "" } = {}) {
  const dentro = `<h2 class="sh-t" id="${id}-t">Titolo ${id}</h2><div class="sh-body">${corpo}</div><div class="sh-foot">${piede}</div>`;
  return `<dialog class="${classe}" id="${id}" aria-labelledby="${id}-t" ${altro}>${modulo ? `<form ${modulo}>${dentro}</form>` : dentro}</dialog>`;
}
const MODULO = bottone("f") + foglio("f", campo("nome", 'value="salvato"') + campo("altro"));
const TESTO = bottone("t") + foglio("t", "<p id='frase'>Una frase da leggere, abbastanza lunga da poterla selezionare.</p>", { modulo: "", piede: annulla("t") });

// una pagina vuota con la libreria, come quella di un'app; `prima` gira prima di ogni script
async function banco(html, opzioni = misure(1440), { prima, hash = "" } = {}) {
  const contesto = await amb.browser.newContext(opzioni);
  if (prima) await contesto.addInitScript(prima);
  const page = await contesto.newPage();
  const errori = [];
  page.on("console", (m) => { if (m.type() === "error") errori.push(m.text()); });
  page.on("pageerror", (e) => errori.push(e.message));
  const url = amb.url("banco");
  await page.route(url, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"><link rel="icon" href="data:,"><link rel="stylesheet" href="pindot/tema.css"><link rel="stylesheet" href="pindot/pindot.css"><script src="pindot/pindot.js" defer></script><title>Banco</title></head><body>\n${html}\n</body></html>` }));
  await page.goto(url + hash);
  await page.evaluate(() => document.fonts.ready);
  return { page, contesto, errori };
}

// le transizioni di entrata e uscita sono finite
const assesta = (page) => page.evaluate(async () => {
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
});
const premi = async (page, dove) => { await page.locator(dove)[(await page.evaluate(() => matchMedia("(pointer:coarse)").matches)) ? "tap" : "click"](); await assesta(page); };
const esc = async (page) => { await page.keyboard.press("Escape"); await assesta(page); };
const aperta = (page, id = "f") => page.locator(`#${id}`).evaluate((d) => d.open && d.matches(":modal"));
const fuoco = (page) => page.evaluate(() => { const e = document.activeElement; return { id: e.id || e.tagName, anello: e.matches(":focus-visible") && getComputedStyle(e).outlineStyle !== "none" }; });
const valore = (page, id) => page.locator(`#${id}`).inputValue();
const riquadro = (page, sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom }; });

test("si apre modale una volta sola: con data-foglio e command insieme, o con uno solo dei due", async () => {
  const { page, contesto, errori } = await banco(MODULO + `<button type="button" id="solo-cmd" command="show-modal" commandfor="f">solo command</button><button type="button" id="solo-dati" data-foglio="f">solo data</button>`);
  await page.evaluate(() => {
    window.comandi = 0;
    window.aperture = 0;
    f.addEventListener("command", () => comandi++);
    f.addEventListener("toggle", (e) => { if (e.newState === "open") aperture++; });
  });
  for (const da of ["apri-f", "solo-cmd", "solo-dati"]) {
    await premi(page, `#${da}`);
    assert.ok(await aperta(page), da);
    await esc(page);
    assert.equal((await fuoco(page)).id, da);
  }
  assert.deepEqual(await page.evaluate(() => [comandi, aperture]), [0, 3], "una strada sola");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("senza script: command apre e chiude; con «open data-aperto» la finestra del server si vede", async () => {
  const { page, contesto, errori } = await banco(MODULO + foglio("g", campo("g1"), { altro: "open data-aperto" }), misure(390, { javaScriptEnabled: false }));
  assert.ok(await page.locator("#g").isVisible());
  // senza script Playwright non riesce a dire se un elemento è fermo: si aspetta l'entrata e si tocca
  const tocca = async (sel) => { await page.waitForTimeout(500); await page.locator(sel).tap({ force: true }); };
  await tocca("#g [data-chiudi]");
  await page.locator("#g").waitFor({ state: "hidden" });
  await tocca("#apri-f");
  assert.ok(await aperta(page));
  await tocca("#f [data-chiudi]");
  await page.locator("#f").waitFor({ state: "hidden" });
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("data-aperto: si apre modale da sé, anche se scritta «open»; col dito la tastiera non si apre", async () => {
  for (const altro of ["data-aperto", "open data-aperto"]) {
    const { page, contesto, errori } = await banco(foglio("f", campo("nome"), { altro }), misure(390));
    await assesta(page);
    assert.ok(await aperta(page), altro);
    assert.equal((await fuoco(page)).id, "f");
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("data-aperto con le linguette dentro: il fuoco va al campo di quella aperta", async () => {
  const dentro = `<div class="viste" data-viste aria-label="Parti"><a href="#s1">Dati</a><a href="#s2" aria-current="true">Quota</a></div><section id="s1">${campo("nome")}</section><section id="s2">${campo("quota")}</section>`;
  const { page, contesto, errori } = await banco(foglio("f", dentro, { altro: "data-aperto" }));
  await assesta(page);
  assert.ok(await aperta(page));
  await page.keyboard.type("50");
  assert.equal(await valore(page, "quota"), "50");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("al centro da 520 in su, dal basso sotto: angoli tondi solo in alto, largo quanto lo schermo; «largo» sul grande", async () => {
  for (const [w, sotto, largo] of [[360, true, 0], [390, true, 0], [519, true, 0], [520, false, 488], [900, false, 560], [1440, false, 560]]) {
    const { page, contesto } = await banco(MODULO, misure(w));
    await premi(page, "#apri-f");
    const r = await riquadro(page, "#f");
    const angoli = await page.locator("#f").evaluate((e) => getComputedStyle(e).borderRadius);
    if (sotto) assert.deepEqual([r.x, r.w, r.b, angoli], [0, w, 844, "26px 26px 0px 0px"], `${w}`);
    else {
      assert.deepEqual([r.w, angoli], [largo, "26px"], `${w}`);
      assert.ok(Math.abs(r.x + r.w / 2 - w / 2) < 1 && Math.abs(r.y + r.h / 2 - 422) < 1, `${w}: al centro`);
    }
    await contesto.close();
  }
  for (const [w, largo] of [[900, 680], [700, 560]]) {
    const { page, contesto } = await banco(bottone("f") + foglio("f", "<p>testo</p>", { classe: "foglio largo" }), misure(w));
    await premi(page, "#apri-f");
    assert.equal((await riquadro(page, "#f")).w, largo, `largo a ${w}`);
    await contesto.close();
  }
});

test("senza modulo, mentre esce resta impaginata come da aperta", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto } = await banco(TESTO, misure(w));
    await premi(page, "#apri-t");
    const forma = () => page.locator("#t").evaluate((d) => [d.offsetHeight, ...Array.from(d.children, (e) => [e.offsetTop, e.offsetWidth, e.offsetHeight])]);
    const prima = await forma();
    await page.locator("#t").evaluate((d) => {
      d.close();
      getComputedStyle(d).display;
      d.getAnimations().forEach((a) => { a.pause(); a.currentTime = a.effect.getTiming().duration / 2; });
    });
    assert.ok(await page.locator("#t").isVisible(), "sta ancora uscendo");
    assert.deepEqual(await forma(), prima, `${w}`);
    await contesto.close();
  }
});

// le transizioni della finestra appena dopo il gesto: proprietà, durata, curva, punto di partenza
const transizioni = (page) => page.evaluate(() => Object.fromEntries(document.getAnimations()
  .filter((a) => a.effect.target.id === "f" && !a.effect.pseudoElement && /^(opacity|transform)$/.test(a.transitionProperty))
  .map((a) => [a.transitionProperty, [a.effect.getTiming().duration, a.effect.getTiming().easing, a.effect.getKeyframes()[0][a.transitionProperty]]])));

test("entra dal basso in 400 ms o con scala .96; esce più in fretta; con «movimento ridotto» solo opacità", async () => {
  const foglioCurva = "cubic-bezier(0.32, 0.72, 0, 1)", curva = "cubic-bezier(0.23, 1, 0.32, 1)";
  for (const [w, ridotto] of [[390, false], [1440, false], [390, true], [1440, true]]) {
    const { page, contesto } = await banco(MODULO, misure(w, ridotto ? { reducedMotion: "reduce" } : {}));
    await page.locator("#apri-f").click();
    const entra = await transizioni(page);
    await assesta(page);
    await page.keyboard.press("Escape");
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const esce = await transizioni(page);
    const dove = `${w} ridotto ${ridotto}`;
    if (ridotto) {
      assert.deepEqual([Object.keys(entra), Object.keys(esce)], [["opacity"], ["opacity"]], dove);
      assert.ok(esce.opacity[0] < entra.opacity[0], dove);
    } else if (w < 520) {
      assert.deepEqual(Object.keys(entra), ["transform"], dove);
      assert.deepEqual(entra.transform.slice(0, 2), [400, foglioCurva], dove);
      assert.match(entra.transform[2], /translateY\(100%\)|matrix\(1, 0, 0, 1, 0, [1-9]/, "parte da sotto");
      assert.deepEqual(esce.transform.slice(0, 2), [240, foglioCurva], dove);
    } else {
      assert.deepEqual(entra.transform, [240, curva, "scale(0.96)"], dove);
      assert.deepEqual([entra.opacity[0], esce.transform[0], esce.opacity[0]], [240, 160, 160], dove);
    }
    await assesta(page);
    assert.ok(await page.locator("#f").isHidden(), "dopo l'uscita sparisce");
    await contesto.close();
  }
});

test("fuoco all'apertura: primo campo con mouse e tastiera; la finestra col dito, senza anello; autofocus vince", async () => {
  const CONFERMA = bottone("c") + foglio("c", "<p id='d'>Non si recupera.</p>", { piede: '<button type="button" class="btn pericolo">Elimina</button>' + annulla("c").replace("data-chiudi", "data-chiudi autofocus"), altro: 'role="alertdialog" aria-describedby="d"' });
  // una conferma annidata (ancora chiusa) non conta come autofocus della finestra che la contiene
  const NIDO = bottone("n") + foglio("n", campo("nn")).replace(/<\/dialog>$/, foglio("k", "<p>Sicuro?</p>", { piede: annulla("k").replace("data-chiudi", "data-chiudi autofocus") }) + "</dialog>");
  for (const w of [390, 1440]) {
    const { page, contesto } = await banco(MODULO + CONFERMA + NIDO, misure(w));
    await premi(page, "#apri-n");
    assert.equal((await fuoco(page)).id, w < 760 ? "n" : "nn", `${w}: conferma annidata`);
    await esc(page);
    await premi(page, "#apri-f");
    assert.deepEqual(await fuoco(page), w < 760 ? { id: "f", anello: false } : { id: "nome", anello: true }, `${w}`);
    assert.equal(await page.locator("#f").getAttribute("autofocus"), null);
    await esc(page);
    await premi(page, "#apri-c");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Annulla", "conferma");
    await esc(page);
    await page.locator("#apri-f").focus();
    await page.keyboard.press("Enter");
    await assesta(page);
    assert.equal((await fuoco(page)).id, "nome", `${w}: da tastiera`);
    await contesto.close();
  }
});

test("Esc conserva il testo scritto; «Annulla» rimette i valori salvati e toglie gli errori", async () => {
  const { page, contesto } = await banco(bottone("f") + foglio("f", campo("nome", 'value="salvato" required') + campo("altro", "required"), { modulo: 'method="dialog" data-errori="Non salvato"' }));
  await premi(page, "#apri-f");
  await page.locator("#nome").fill("scritto");
  await esc(page);
  assert.ok(!(await aperta(page)));
  await premi(page, "#apri-f");
  assert.equal(await valore(page, "nome"), "scritto", "Esc");
  await premi(page, "#f [type=submit]");
  assert.equal(await page.locator("#f .err.blocco").count(), 1);
  await premi(page, "#f [data-chiudi]");
  await premi(page, "#apri-f");
  assert.equal(await valore(page, "nome"), "salvato", "Annulla");
  assert.equal(await page.locator("#f .err, #f [aria-invalid]").count(), 0, "errori spariti");
  // il salvataggio riuscito di un modulo «dialog» chiude e tiene il valore
  await page.locator("#nome").fill("nuovo");
  await page.locator("#altro").fill("x");
  await premi(page, "#f [type=submit]");
  assert.ok(!(await aperta(page)));
  assert.equal(await valore(page, "nome"), "nuovo");
  await contesto.close();

  // «Annulla» con due moduli, anche se un campo si chiama «reset»
  const due = await banco(bottone("d") + foglio("d", `<form>${campo("uno", 'value="a"')}</form><form>${campo("reset", 'value="b"')}</form>`, { modulo: "", piede: annulla("d") }));
  await premi(due.page, "#apri-d");
  await due.page.locator("#uno").fill("x");
  await due.page.locator("#reset").fill("y");
  await premi(due.page, "#d [data-chiudi]");
  assert.deepEqual([await aperta(due.page, "d"), await valore(due.page, "uno"), await valore(due.page, "reset"), due.errori], [false, "a", "b", []]);
  await due.contesto.close();
});

test("con le barre di scorrimento che occupano posto la pagina sotto non si allarga", async (t) => {
  // Playwright le nasconde: serve un browser con le barre vere
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  t.after(() => browser.close());
  const contesto = await browser.newContext(misure(1440));
  const page = await contesto.newPage();
  await page.goto(amb.url(PAGINA));
  const larga = () => page.evaluate(() => document.body.getBoundingClientRect().width);
  const prima = await larga();
  assert.ok(await page.evaluate(() => innerWidth > document.documentElement.clientWidth), "la barra c'è");
  await page.locator('[data-foglio="orari"]').click();
  assert.equal(await larga(), prima);
});

test("se l'app annulla il clic di «Annulla», anche con un ascoltatore delegato, la finestra resta e il testo pure", async () => {
  const { page, contesto } = await banco(MODULO);
  await page.evaluate(() => document.addEventListener("click", (e) => { if (window.ferma && e.target.closest("[data-chiudi]")) e.preventDefault(); }));
  await premi(page, "#apri-f");
  await page.locator("#nome").fill("scritto");
  await page.evaluate(() => { window.ferma = true; });
  await premi(page, "#f [data-chiudi]");
  assert.ok(await aperta(page));
  assert.equal(await valore(page, "nome"), "scritto");
  await page.evaluate(() => { window.ferma = false; });
  await premi(page, "#f [data-chiudi]");
  assert.ok(!(await aperta(page)));
  await contesto.close();
});

test("tocco fuori: chiude solo il testo da leggere, mai un modulo, un campo o una conferma; non passa a ciò che sta sotto", async () => {
  const html = `<button type="button" id="sotto" style="position:fixed;inset:0 0 auto 0;height:120px">sotto</button><div style="margin-top:200px">${MODULO}${TESTO}${bottone("c")}${bottone("campo")}</div>` +
    foglio("c", "<p>Non si recupera.</p>", { modulo: "", altro: 'role="alertdialog"', piede: annulla("c") }) +
    foglio("campo", campo("libero"), { modulo: "", piede: annulla("campo") });
  for (const [w, safari] of [[390, false], [390, true], [1440, false]]) { // col mouse il conto c'è sempre
    const { page, contesto } = await banco(html, misure(w));
    if (safari) await senzaConteggio(page);
    await page.evaluate(() => { window.sotto_ = 0; sotto.addEventListener("click", () => sotto_++); });
    for (const [id, chiude] of [["t", true], ["f", false], ["campo", false], ["c", false]]) {
      await premi(page, `#apri-${id}`);
      if (w < 760) await page.touchscreen.tap(20, 20);
      else await page.mouse.click(20, 20);
      await assesta(page);
      assert.equal(await aperta(page, id), !chiude, `${w} ${id}`);
      if (!chiude) await esc(page);
    }
    assert.equal(await page.evaluate(() => sotto_), 0, "il tocco è passato sotto");
    // il secondo clic (o tocco) del gesto che apre cade sul velo e non la richiude
    const p = await riquadro(page, "#apri-t"), x = p.x + p.w / 2, y = p.y + p.h / 2;
    if (w < 760) {
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(120);
      await page.touchscreen.tap(x, y);
    } else await page.locator("#apri-t").dblclick();
    await assesta(page);
    assert.ok(await aperta(page, "t"), `${w} ${safari}: doppio`);
    // passato il mezzo secondo un tocco sul velo, nello stesso punto, la chiude
    await page.waitForTimeout(560);
    if (w < 760) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await assesta(page);
    assert.ok(!(await aperta(page, "t")), `${w} ${safari}: dopo`);
    await contesto.close();
  }
  // il modulo dell'avviso del server, entrato nella finestra, non è un modulo suo
  const { page, contesto } = await banco(TESTO + '<div class="toast" role="status"><span>Spostato</span><form method="post"><button class="btn ib" aria-label="Annulla">↶</button></form></div>');
  // niente «premi»: aspetterebbe anche l'orologio dell'avviso, che intanto sparisce
  await page.locator("#apri-t").click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#t .toast form").count(), 1);
  await page.mouse.click(20, 20);
  await page.waitForTimeout(100);
  assert.ok(!(await aperta(page, "t")), "con l'avviso del server");
  await contesto.close();
});

test("tocco fuori: non chiude se la pressione comincia o finisce dentro (selezione trascinata), né sul fondo della finestra", async () => {
  const { page, contesto } = await banco(TESTO);
  await premi(page, "#apri-t");
  await page.locator("#t").evaluate((e) => { e.style.padding = "var(--spazio-6)"; }); // lì il bersaglio è la finestra stessa
  const p = await riquadro(page, "#frase"), d = await riquadro(page, "#t");
  for (const [da, a] of [[[p.x + 20, p.y + 10], [20, 20]], [[20, 20], [p.x + 20, p.y + 10]], [[d.x + 4, d.y + d.h / 2], [d.x + 4, d.y + d.h / 2]]]) {
    await page.mouse.move(...da);
    await page.mouse.down();
    await page.mouse.move(...a, { steps: 4 });
    await page.mouse.up();
    await assesta(page);
    assert.ok(await aperta(page, "t"), `${da} → ${a}`);
  }
  await page.mouse.click(20, 20, { button: "right" });
  assert.ok(await aperta(page, "t"), "tasto destro");
  await contesto.close();
});

test("alla chiusura il fuoco torna al comando, senza anello dopo tocco o clic, con l'anello da tastiera", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto } = await banco(MODULO, misure(w));
    await premi(page, "#apri-f");
    await premi(page, "#f [data-chiudi]");
    assert.deepEqual(await fuoco(page), { id: "apri-f", anello: false }, `${w}`);
    await page.keyboard.press("Enter");
    await assesta(page);
    await esc(page);
    assert.deepEqual(await fuoco(page), { id: "apri-f", anello: true }, `${w} tastiera`);
    // aperta da tastiera e chiusa col puntatore: l'anello di prima non deve restare
    await page.keyboard.press("Enter");
    await assesta(page);
    await premi(page, "#f [data-chiudi]");
    assert.deepEqual(await fuoco(page), { id: "apri-f", anello: false }, `${w} tastiera poi puntatore`);
    await contesto.close();
  }
});

test("il fuoco torna anche se il clic non lo aveva dato (Safari) e se la apre uno script con showModal()", async () => {
  const { page, contesto } = await banco(MODULO + '<button type="button" id="script">da script</button><button type="button" id="dopo">dopo</button>');
  // element.click() non dà il fuoco, come un clic in Safari
  await page.evaluate(() => document.querySelector("#apri-f").click());
  await assesta(page);
  await esc(page);
  assert.equal((await fuoco(page)).id, "apri-f");
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector("#apri-f").click(); });
  await assesta(page);
  await premi(page, "#f [data-chiudi]");
  assert.deepEqual(await fuoco(page), { id: "apri-f", anello: false }, "chiusa col mouse");
  await page.evaluate(() => {
    document.activeElement.blur();
    script.addEventListener("click", () => Promise.resolve().then(() => f.showModal()));
    script.click();
  });
  await assesta(page);
  assert.ok(await aperta(page));
  await esc(page);
  assert.equal((await fuoco(page)).id, "script");
  // l'app che dopo aver chiuso sposta il fuoco altrove non viene scavalcata; chi riapre subito resta dentro
  await premi(page, "#apri-f");
  await page.evaluate(() => { f.close(); document.querySelector("#dopo").focus(); });
  await assesta(page);
  assert.equal((await fuoco(page)).id, "dopo");
  await premi(page, "#apri-f");
  await page.evaluate(() => { f.close(); f.showModal(); });
  await assesta(page);
  assert.ok(await page.evaluate(() => f.contains(document.activeElement)));
  await contesto.close();
});

test("aperta da una voce di menu (che intanto si è chiuso), il fuoco torna a chi ha aperto il menu (pindotDa)", async () => {
  const html = `<button type="button" id="puntini">⋯</button>
    <dialog class="menu" id="m" popover aria-label="Azioni"><button type="button" class="menu-v" id="voce" data-foglio="f">Modifica</button><button type="button" class="menu-v" id="voce-js">Modifica da script</button></dialog>
    ${foglio("f", campo("nome"))}`;
  // «senza fuoco»: il ⋯ premuto in Safari, o il tasto destro su una riga, non lasciano il fuoco da nessuna parte
  for (const [modo, voce] of [["popover", "voce"], ["modale", "voce"], ["popover", "voce-js"], ["senza fuoco", "voce"]]) {
    const { page, contesto, errori } = await banco(html, misure(modo === "modale" ? 390 : 1440));
    await page.evaluate((modo) => {
      puntini.addEventListener("click", () => { m.pindotDa = puntini; if (modo === "modale") m.showModal(); else m.showPopover(); });
      // come il menu vero: si chiude prima che la finestra si apra
      document.addEventListener("click", (e) => { if (e.target.closest(".menu-v")) { if (modo === "modale") m.close(); else m.hidePopover(); if (e.target.id === "voce-js") f.showModal(); } });
    }, modo);
    if (modo === "senza fuoco") await page.evaluate(() => puntini.click());
    else await premi(page, "#puntini");
    await premi(page, `#${voce}`);
    assert.ok(await aperta(page), `${modo} ${voce}`);
    await esc(page);
    assert.equal((await fuoco(page)).id, "puntini", `${modo} ${voce}`);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("se chi l'ha aperta non c'è più, nessun errore e il fuoco resta lì vicino", async () => {
  const { page, contesto, errori } = await banco(`<ul id="elenco"><li id="riga">${bottone("f")}</li><li>altra</li></ul>${foglio("f", campo("nome"))}`);
  await premi(page, "#apri-f");
  await page.evaluate(() => riga.remove());
  await esc(page);
  assert.equal((await fuoco(page)).id, "elenco");
  await page.evaluate(() => document.activeElement.blur());
  assert.equal(await page.locator("#elenco").getAttribute("tabindex"), null, "il tabindex aggiunto se ne va");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("una finestra sopra un'altra: Esc chiude solo quella sopra, il fuoco torna al posto giusto; nata dopo da uno script", async () => {
  const { page, contesto } = await banco(bottone("f") + foglio("f", campo("nome") + bottone("t", "Orari")) + foglio("t", "<p>Orari.</p>", { modulo: "", piede: annulla("t") }));
  await premi(page, "#apri-f");
  await page.locator("#nome").fill("scritto");
  await premi(page, "#apri-t");
  await esc(page);
  assert.deepEqual([await aperta(page, "t"), await aperta(page), (await fuoco(page)).id], [false, true, "apri-t"]);
  await premi(page, "#apri-t");
  await page.mouse.click(20, 20);
  await assesta(page);
  assert.deepEqual([await aperta(page, "t"), await aperta(page), await valore(page, "nome")], [false, true, "scritto"], "tocco fuori su quella sopra");
  await esc(page);
  assert.equal((await fuoco(page)).id, "apri-f");
  await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html), bottone("n") + foglio("n", campo("nato", 'value="a"')));
  await premi(page, "#apri-n");
  assert.equal((await fuoco(page)).id, "nato");
  await page.locator("#nato").fill("b");
  await premi(page, "#n [data-chiudi]");
  assert.deepEqual([await valore(page, "nato"), (await fuoco(page)).id], ["a", "apri-n"]);
  // la prima si chiude mentre si apre la seconda (al clic, o da script subito dopo): poi il fuoco torna a chi aveva aperto la prima
  await page.evaluate(() => {
    const main = document.createElement("main");
    main.append(...document.body.querySelectorAll(":scope > :is(button, dialog)"));
    document.body.append(main);
    document.addEventListener("click", (e) => { if (window.come === "clic" && e.target.id === "apri-t") f.close(); });
  });
  for (const come of ["clic", "script"]) {
    await premi(page, "#apri-f");
    await page.evaluate((come) => { window.come = come; }, come);
    if (come === "clic") await premi(page, "#apri-t");
    else await page.evaluate(() => { document.querySelector("#apri-t").focus(); t.showModal(); f.close(); });
    await assesta(page);
    await esc(page);
    assert.equal((await fuoco(page)).id, "apri-f", come);
  }
  await contesto.close();
});

const ALTA = `<div style="height:2000px">${bottone("f")}</div>` + foglio("f", Array.from({ length: 14 }, (_, i) => campo(`c${i}`)).join(""));

test("contenuto più alto dello schermo: scorre solo sh-body, e la pagina sotto non si muove, nemmeno sul velo", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto } = await banco(ALTA, misure(w));
    await premi(page, "#apri-f");
    const prima = [await riquadro(page, "#f .sh-t"), await riquadro(page, "#f .sh-foot")];
    const r = await riquadro(page, "#f"), corpo = await riquadro(page, "#f .sh-body");
    assert.ok(r.y >= 16 && r.b <= 844, `${w}: sta nello schermo`);
    const cdp = w < 760 && await contesto.newCDPSession(page);
    const scorri = async (x, y) => {
      if (cdp) { // il dito trascina in su di 250 px
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 25 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else { await page.mouse.move(x, y); await page.mouse.wheel(0, 400); }
      await page.waitForTimeout(300);
    };
    for (const [x, y] of [[10, 10], [r.x + 40, prima[0].y + 20], [r.x + 40, prima[1].y + 8]]) await scorri(x, y);
    assert.equal(await page.evaluate(() => scrollY), 0, `${w}: la pagina si è mossa`);
    await scorri(corpo.x + 40, corpo.y + corpo.h / 2);
    for (let i = 0; i < 3; i++) await scorri(corpo.x + 40, corpo.y + corpo.h / 2); // oltre il fondo
    assert.ok(await page.locator("#f .sh-body").evaluate((b) => b.scrollTop > 0));
    assert.deepEqual([await riquadro(page, "#f .sh-t"), await riquadro(page, "#f .sh-foot")], prima, "titolo e piede fermi");
    assert.equal(await page.evaluate(() => scrollY), 0, "in fondo a sh-body lo scorrimento non passa sotto");
    await esc(page);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(200);
    assert.ok(await page.evaluate(() => scrollY > 0), "chiusa, la pagina torna a scorrere");
    await contesto.close();
  }
});

// il campo col fuoco si vede per intero, sopra il piede e dentro la finestra
const inVista = (page) => page.evaluate(() => {
  const c = document.activeElement.getBoundingClientRect(), d = document.querySelector("#f");
  const p = d.querySelector(".sh-foot").getBoundingClientRect(), b = d.querySelector(".sh-body").getBoundingClientRect();
  return c.height > 0 && c.top >= b.top - 1 && c.bottom <= Math.min(b.bottom, p.top) + 1 && c.bottom <= innerHeight;
});
const righePiede = (page) => page.locator("#f .sh-foot .btn").evaluateAll((l) => new Set(l.map((b) => Math.round(b.getBoundingClientRect().y))).size);

test("schermo alto 320 (tastiera, zoom) e telefono in orizzontale: il campo col fuoco si vede, il piede su una riga", async () => {
  for (const [w, h] of [[360, 320], [390, 320], [844, 390], [720, 450]]) {
    const { page, contesto } = await banco(ALTA, misure(w, { viewport: { width: w, height: h } }));
    await premi(page, "#apri-f");
    for (const id of ["c13", "c0", "c7"]) {
      await page.locator(`#${id}`).focus();
      assert.ok(await inVista(page), `${w}×${h} ${id}`);
    }
    assert.equal(await righePiede(page), 1, `${w}×${h}`);
    // anche con due nomi lunghi i comandi restano affiancati
    if (h <= 320) {
      await page.locator("#f .sh-foot .btn").evaluateAll(([a, b]) => { a.textContent = "Annulla l’iscrizione"; b.textContent = "Salva e manda la richiesta"; });
      assert.equal(await righePiede(page), 1, `${w}×${h} nomi lunghi`);
    }
    await contesto.close();
  }
});

test("schermo bassissimo (orizzontale con la tastiera): scorre tutta la finestra e campo e comandi si raggiungono", async () => {
  const { page, contesto } = await banco(ALTA, misure(844, { viewport: { width: 844, height: 180 } }));
  await premi(page, "#apri-f");
  await page.locator("#c5").focus();
  assert.ok((await riquadro(page, "#f .sh-body")).h >= 96);
  assert.ok(await page.evaluate(() => { const c = c5.getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight; }));
  await page.locator("#f [type=submit]").scrollIntoViewIfNeeded();
  assert.ok((await riquadro(page, "#f [type=submit]")).b <= 180);
  await contesto.close();
});

// visualViewport finto: la tastiera che copre la pagina senza accorciarla (Safari non aggiornato)
const FINTA = `const v = new EventTarget(); Object.assign(v, { offsetTop: 0, scale: 1 }); let h = null;
  Object.defineProperty(v, "height", { get: () => h ?? innerHeight, set: (x) => { h = x; } });
  Object.defineProperty(window, "visualViewport", { get: () => v, configurable: true });`;
const tastiera = (page, valori) => page.evaluate((v) => { Object.assign(visualViewport, v); visualViewport.dispatchEvent(new Event("resize")); }, valori);

test("tastiera del telefono: la finestra si alza e si accorcia; si annulla se la pagina è già corta; lo zoom non conta", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto, errori } = await banco(ALTA, misure(w), { prima: FINTA });
    await premi(page, "#apri-f");
    const piena = await riquadro(page, "#f");
    // ingrandendo con due dita, e tornando, lo scorrimento resta dov'è anche se un campo ha il fuoco
    await page.locator("#c0").focus();
    await page.locator("#f .sh-body").evaluate((b) => { b.scrollTop = 500; });
    await tastiera(page, { height: 422, scale: 2 });
    await tastiera(page, { height: 844, scale: 1 });
    assert.equal(await page.locator("#f .sh-body").evaluate((b) => b.scrollTop), 500, `${w}: lo zoom ha spostato sh-body`);
    await page.locator("#c6").focus();
    await tastiera(page, { height: 444, offsetTop: 0 });
    let r = await riquadro(page, "#f");
    assert.ok(r.y >= 0 && r.b <= 444 && r.h < piena.h, `${w}: ${JSON.stringify(r)}`);
    if (w < 520) assert.equal(r.b, 444);
    assert.ok(await inVista(page), "il campo torna in vista");
    await tastiera(page, { height: 444, offsetTop: 100 }); // Safari che ha spinto la pagina in su
    r = await riquadro(page, "#f");
    assert.ok(r.y >= 100 && r.b <= 544, `${w} spinta: ${JSON.stringify(r)}`);
    await tastiera(page, { height: 444, offsetTop: 0, scale: 2 });
    assert.deepEqual(await riquadro(page, "#f"), piena, "zoom con le dita");
    await tastiera(page, { height: 844, scale: 1 }); // il browser ha già accorciato la pagina
    assert.equal(await page.locator("#f").getAttribute("style") || "", "");
    // aperta con la tastiera già su
    await esc(page);
    await tastiera(page, { height: 444 });
    await premi(page, "#apri-f");
    assert.ok((await riquadro(page, "#f")).b <= 444);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("--finestra-sopra e --finestra-alta dall'app: le finestre stanno sotto una testata di 52 px", async () => {
  const testata = "<style>:root .foglio{--finestra-sopra:52px;--finestra-alta:calc(100dvh - 52px)}</style>";
  const misura = misure(720, { viewport: { width: 720, height: 480 }, hasTouch: false, isMobile: false });
  for (const corpo of [ALTA, MODULO]) {
    const { page, contesto, errori } = await banco(testata + corpo, misura, { prima: FINTA });
    await premi(page, "#apri-f");
    const r = await riquadro(page, "#f");
    assert.ok(r.y >= 52 + 16 && r.b <= 480 - 16, JSON.stringify(r));
    assert.ok(Math.abs((r.y - 52) - (480 - r.b)) < 1, `al centro dello spazio sotto la testata ${JSON.stringify(r)}`);
    // con la tastiera contano le misure di pindot.js; chiusa, tornano quelle dell'app
    await tastiera(page, { height: 300 });
    assert.ok((await riquadro(page, "#f")).b <= 300);
    await tastiera(page, { height: 480 });
    assert.deepEqual(await riquadro(page, "#f"), r);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("il fuoco resta dentro: col Tab non si arriva mai alla pagina sotto", async () => {
  const { page, contesto } = await banco('<a href="#prima">prima</a>' + MODULO + '<a href="#dopo">dopo</a>');
  await premi(page, "#apri-f");
  for (const tasto of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press(tasto);
      assert.ok(await page.evaluate(() => document.activeElement === document.body || f.contains(document.activeElement)));
    }
  }
  await contesto.close();
});

test("data-errori: l'elenco sta nella parte che scorre, si vede e ha il fuoco; il titolo resta in cima", async () => {
  const { page, contesto } = await banco(bottone("f") + foglio("f", Array.from({ length: 8 }, (_, i) => campo(`c${i}`, "required")).join(""), { modulo: 'method="dialog" data-errori="Non salvato"' }), misure(390));
  await premi(page, "#apri-f");
  await page.locator("#f .sh-body").evaluate((b) => { b.scrollTop = 999; });
  await premi(page, "#f [type=submit]");
  assert.equal(await page.locator("#f .sh-body > .err.blocco:first-child").count(), 1);
  assert.ok(await page.evaluate(() => {
    const e = document.querySelector(".err.blocco"), b = document.querySelector("#f .sh-body").getBoundingClientRect();
    return document.activeElement === e && e.getBoundingClientRect().top >= b.top - 1;
  }));
  assert.deepEqual(await page.locator("#f").evaluate((d) => [d.scrollTop, d.scrollHeight - d.clientHeight]), [0, 0], "scorre solo sh-body");
  assert.ok((await riquadro(page, "#f .sh-t")).y >= (await riquadro(page, "#f")).y);
  await contesto.close();

  // dall'elenco a un gruppo di opzioni: anche la domanda resta in vista
  const scelta = await banco(bottone("f") + foglio("f", Array.from({ length: 8 }, (_, i) => campo(`c${i}`)).join("") + '<fieldset class="fld"><legend class="fld-l">Tipo</legend><label class="opt"><input type="radio" name="tipo" required><span>Uno</span></label></fieldset>' + Array.from({ length: 8 }, (_, i) => campo(`d${i}`)).join(""), { modulo: 'method="dialog" data-errori' }), misure(390));
  await premi(scelta.page, "#apri-f");
  await premi(scelta.page, "#f [type=submit]");
  await premi(scelta.page, "#f .err.blocco a");
  assert.ok((await riquadro(scelta.page, "#f legend")).y >= (await riquadro(scelta.page, "#f .sh-body")).y, "la legenda è nascosta");
  await scelta.contesto.close();
});

test("conferma a due tocchi nel piede: il primo Esc disarma, il secondo chiude; col secondo tocco «Annulla» scatta", async () => {
  const piede = '<button type="button" class="btn pericolo" id="via" data-conferma="Sì, elimina">Elimina</button><button type="button" class="btn" data-chiudi data-conferma="Scarta tutto" command="close" commandfor="f">Annulla</button>';
  const { page, contesto } = await banco(bottone("f") + foglio("f", campo("nome"), { piede }));
  await premi(page, "#apri-f");
  await premi(page, "#via");
  await esc(page);
  assert.deepEqual([await aperta(page), await page.locator("#via").textContent()], [true, "Elimina"]);
  await esc(page);
  assert.ok(!(await aperta(page)));
  await premi(page, "#apri-f");
  await premi(page, "#f [data-chiudi]");
  assert.ok(await aperta(page), "armato, non chiude");
  await page.waitForTimeout(500); // prima, un secondo clic conta come doppio
  await premi(page, "#f [data-chiudi]");
  assert.ok(!(await aperta(page)));
  await contesto.close();
});

test("campionario: ogni finestra aperta, a 390, 1440 e col testo grande: contrasti, bersagli, niente di lato", async () => {
  for (const [w, hash] of [[390, ""], [390, "#grande"], [1440, ""], [360, "#grande"]]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA + hash), misure(w));
    const ids = await page.locator("main button[data-foglio]").evaluateAll((l) => l.filter((b) => !b.closest("dialog")).map((b) => b.dataset.foglio));
    assert.ok(ids.length >= 7);
    for (const id of ids) {
      await premi(page, `main button[data-foglio="${id}"]`);
      const r = await page.evaluate(esamina, w < 760);
      assert.deepEqual([r.largo, r.contrasti, r.piccoli], [w, [], []], `${w}${hash} ${id}`);
      const d = await page.locator(`#${id}`).evaluate((d) => {
        const b = d.querySelector(".sh-body");
        return { lato: d.scrollWidth - d.clientWidth, corpoLato: b.scrollWidth - b.clientWidth, titolo: d.querySelector(".sh-t").offsetHeight, corpo: b.clientHeight };
      });
      assert.deepEqual([d.lato, d.corpoLato], [0, 0], `${w}${hash} ${id}: scorre di lato`);
      assert.ok(d.titolo <= 844 * 0.3 + 1 && d.corpo >= 50, `${w}${hash} ${id}: titolo ${d.titolo}, corpo ${d.corpo}`);
      const stacchi = await page.locator(`#${id} .sh-body > p + .fld`).evaluateAll((l) => l.map((f) => f.getBoundingClientRect().top - f.previousElementSibling.getBoundingClientRect().bottom));
      assert.ok(stacchi.every((s) => s > 11), `${w}${hash} ${id}: testo attaccato al campo (${stacchi})`);
      await esc(page);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("colori forzati: la finestra ha il contorno", async () => {
  const { page, contesto } = await banco(MODULO, misure(1440, { forcedColors: "active" }));
  await premi(page, "#apri-f");
  assert.equal(await page.locator("#f").evaluate((e) => getComputedStyle(e).borderTopWidth), "1px");
  await contesto.close();
});

test("ampio: fino a 860 da 760 in su, coi margini di «largo»; sotto è come le altre", async () => {
  const lato = parseFloat(require("../tokens.json").larghezza.finestra.$value);
  for (const [larghezza, attesa] of [[1440, lato], [800, 800 - 48], [759, 560], [390, 390]]) {
    const { page, contesto } = await banco(bottone("f") + foglio("f", campo("nome"), { classe: "foglio ampio" }), misure(larghezza));
    await page.locator("#apri-f").click();
    await assesta(page);
    assert.equal(await page.locator("#f").evaluate((e) => e.offsetWidth), attesa, `${larghezza}`);
    await contesto.close();
  }
});

// ----- si chiude trascinandola in giù -----
const CAMPI4 = campo("nome") + campo("due") + campo("tre") + campo("quattro");
const TIRO = bottone("f") + foglio("f", CAMPI4) + bottone("c") + foglio("c", "<p>Non si recupera.</p>", { modulo: "", piede: annulla("c"), altro: 'role="alertdialog"' });
// Safari e Firefox: niente «overlay», e chiusa la finestra sparisce di colpo
const SENZA_OVERLAY = () => {
  const s = CSS.supports.bind(CSS);
  CSS.supports = (p, v) => p === "overlay" ? false : s(p, v);
  addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = ".foglio:not([open]){transition:none!important}"; document.head.append(st); });
};
const maniglia = (page, sel = "#f") => page.locator(sel).evaluate((e) => getComputedStyle(e, "::before").content !== "none");
const tira = (page, id = "f") => page.locator(`#${id}`).evaluate((d) => d.hasAttribute("data-tira"));
const stile = (page, id = "f") => page.locator(`#${id}`).evaluate((d) => d.getAttribute("style") || "");
const cima = (page, id = "f") => page.locator(`#${id}`).evaluate((d) => d.getBoundingClientRect().top);

// apre la finestra col dito, scrive, trascina dal bersaglio, aspetta che tutto si fermi
async function tiro(passi, { id = "f", bersaglio = ".sh-t", html = TIRO, opzioni = misure(390), prima, preparo, ...come } = {}) {
  const r = await banco(html, opzioni, { prima });
  const { page, contesto } = r;
  if (preparo) await page.evaluate(preparo);
  await premi(page, `#apri-${id}`);
  if (await page.locator("#nome").count() && id === "f") await page.locator("#nome").fill("scritto");
  const d = await dito(contesto, page, `#${id} ${bersaglio}`);
  await d.trascina(passi, come);
  await assesta(page);
  return r;
}

// [nome, passi, resta aperta, come]
const GESTI = [
  ["lento e lungo chiude", [40, 100, 180, 260, 320], false, { sosta: 200 }],
  ["corto torna su", [20, 40, 60], true, { ms: 60, sosta: 200 }],
  ["strappo chiude", [30, 100], false, { orari: true }],
  ["strappo poi sosta torna su", [30, 100], true, { orari: true, sosta: 250 }],
  ["in su non si muove", [-20, -80], true],
  ["preso dal sistema torna su", [100, 300], true, { annulla: true }],
  ["di lato non si muove", [[15, 60], [20, 200]], true],
];
for (const [nome, passi, resta, come] of GESTI) {
  test(`trascinata dal titolo: ${nome}`, async () => {
    const { page, contesto, errori } = await banco(TIRO, misure(390));
    await premi(page, "#apri-f");
    await page.locator("#nome").fill("scritto");
    const riposo = await cima(page);
    const d = await dito(contesto, page, "#f .sh-t");
    if (Array.isArray(passi[0])) {
      await d.giu();
      for (const [y, x] of passi) await d.muovi(y, x);
      assert.equal(await cima(page), riposo, "non si è mossa");
      await d.su();
    } else await d.trascina(passi, come);
    await assesta(page);
    assert.equal(await aperta(page), resta);
    assert.equal(await valore(page, "nome"), "scritto", "il testo resta");
    assert.equal(await stile(page), "", "nessuno stile del gesto rimasto");
    if (resta) assert.equal(await cima(page), riposo);
    else assert.equal((await fuoco(page)).id, "apri-f");
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

test("trascinata: segue il dito, e chiude come Esc; se l'app la trattiene torna su (anche senza requestClose e come in Safari)", async () => {
  for (const [dove, prima] of [["Chromium"], ["senza overlay", SENZA_OVERLAY], ["senza requestClose", () => delete HTMLDialogElement.prototype.requestClose]]) {
    for (const trattiene of [false, true]) {
      const { page, contesto, errori } = await banco(TIRO, misure(390), { prima });
      await page.evaluate((trattiene) => { window.annulli = 0; f.addEventListener("cancel", (e) => { annulli++; if (trattiene) e.preventDefault(); }); }, trattiene);
      await premi(page, "#apri-f");
      const riposo = await cima(page);
      const d = await dito(contesto, page, "#f .sh-t");
      await d.giu();
      for (const y of [30, 200]) await d.muovi(y);
      assert.equal(Math.round(await cima(page) - riposo), 190, `${dove}: sotto il dito, meno la soglia`);
      await d.su();
      await assesta(page);
      // la discesa di Safari finisce, poi chiude o torna su: un altro giro
      await assesta(page);
      assert.deepEqual([await aperta(page), await page.evaluate(() => annulli), await stile(page), errori], [trattiene, 1, "", []], `${dove} ${trattiene}`);
      if (trattiene) assert.equal(await cima(page), riposo, dove);
      await contesto.close();
    }
  }
});

test("dove «overlay» non c'è, prima scende da dov'è il dito e poi si chiude", async () => {
  const { page, contesto } = await banco(TIRO, misure(390), { prima: SENZA_OVERLAY });
  await premi(page, "#apri-f");
  const riposo = await cima(page);
  const d = await dito(contesto, page, "#f .sh-t");
  await d.trascina([30, 260], { sosta: 200 });
  const [aperto, discesa] = await page.evaluate(() => [f.open, f.getAnimations().filter((a) => !a.transitionProperty).map((a) => [a.effect.getTiming().duration, a.effect.getTiming().easing, a.effect.getKeyframes()[0].transform])]);
  assert.equal(aperto, true, "non ancora chiusa");
  assert.deepEqual(discesa, [[240, "cubic-bezier(0.32, 0.72, 0, 1)", "translateY(250px)"]]);
  assert.ok(await cima(page) >= riposo + 250, "non salta su");
  await assesta(page);
  assert.equal(await aperta(page), false);
  await contesto.close();
});

test("«movimento ridotto»: segue il dito, svanisce da dov'è senza saltare su, e riaperta non ha resti", async () => {
  const { page, contesto } = await banco(TIRO, misure(390, { reducedMotion: "reduce" }));
  await premi(page, "#apri-f");
  const riposo = await cima(page);
  const d = await dito(contesto, page, "#f .sh-t");
  await d.trascina([30, 260], { sosta: 200 });
  assert.equal(Math.round(await cima(page) - riposo), 250, "mentre svanisce resta lì");
  await assesta(page);
  assert.match(await stile(page), /translateY\(250px\)/, "chiusa, lo stile resta fino alla riapertura");
  assert.equal(await page.evaluate(() => f.open), false);
  await assesta(page);
  await premi(page, "#apri-f");
  assert.deepEqual([await cima(page), await stile(page)], [riposo, ""]);
  await contesto.close();
});

test("conferma, corpo e titolo che scorre non si trascinano", async () => {
  const lungo = () => { document.getElementById("f-t").textContent = "Titolo molto lungo ".repeat(60); };
  for (const [nome, passi, come] of [
    ["conferma", [60, 200], { id: "c" }],
    ["dal corpo", [60, 300], { bersaglio: ".sh-body" }],
    ["titolo che scorre, in giù", [60, 300], { preparo: lungo }],
  ]) {
    const { page, contesto, errori } = await tiro(passi, come);
    assert.deepEqual([await aperta(page, come.id), await stile(page, come.id), errori], [true, "", []], nome);
    await contesto.close();
  }
  // il dito in su su un titolo che scorre lo legge
  const { page, contesto } = await tiro([-30, -60, -90, -120], { preparo: lungo });
  assert.ok(await aperta(page));
  assert.ok(await page.locator("#f .sh-t").evaluate((t) => t.scrollTop > 0), "il titolo è scorso");
  assert.equal(await tira(page), false);
  await contesto.close();
});

test("la maniglia c'è solo dove il gesto c'è, non alza la finestra, e il contenuto cambiato si corregge al tocco", async () => {
  for (const [dove, opzioni, attesa] of [
    ["telefono", misure(390), true],
    ["finestra stretta col mouse", { viewport: { width: 390, height: 844 } }, false],
    ["al centro col dito", misure(600), false],
    ["computer", misure(900), false],
    ["senza script", misure(390, { javaScriptEnabled: false }), false],
  ]) {
    const { page, contesto } = await banco(TIRO, opzioni);
    for (const [id, c] of [["f", attesa], ["c", false]]) {
      if (opzioni.javaScriptEnabled === false) await page.locator(`#apri-${id}`).tap();
      else await premi(page, `#apri-${id}`);
      await page.waitForTimeout(500);
      assert.equal(await maniglia(page, `#${id}`), c, `${dove} ${id}`);
      if (c) {
        const alta = () => page.locator(`#${id}`).evaluate((d) => [d.offsetHeight, d.querySelector(".sh-t").offsetHeight]);
        const con = await alta();
        await page.locator(`#${id}`).evaluate((d) => d.removeAttribute("data-tira"));
        assert.deepEqual(await alta(), con, "la stessa altezza senza maniglia");
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
    }
    await contesto.close();
  }
  // coi colori forzati un fondo dell'autore sparisce: la maniglia prende quello del testo, con e senza modulo
  for (const id of ["f", "c"]) {
    const html = TIRO.replace(/ role="alertdialog"/, ""); // «c» non ha il modulo
    const forzati = await banco(html, misure(390, { forcedColors: "active" }));
    await premi(forzati.page, `#apri-${id}`);
    assert.equal(await forzati.page.locator(`#${id}`).evaluate((d) => getComputedStyle(d, "::before").backgroundColor), await forzati.page.locator(`#${id} .sh-t`).evaluate((t) => getComputedStyle(t).color), id);
    await forzati.contesto.close();
  }
  // ruotato o allargato a finestra aperta, la maniglia va e viene
  const { page, contesto } = await banco(TIRO, misure(390));
  await premi(page, "#apri-f");
  for (const [w, c] of [[700, false], [390, true]]) {
    await page.setViewportSize({ width: w, height: 844 });
    await page.waitForFunction((c) => f.hasAttribute("data-tira") === c, c, { timeout: 2000 });
  }
  // l'app allunga il titolo a finestra aperta: al primo tocco il gesto non c'è più
  await assesta(page);
  await page.evaluate(() => { document.getElementById("f-t").textContent = "Titolo molto lungo ".repeat(60); });
  const d = await dito(contesto, page, "#f .sh-t");
  await d.trascina([60, 300]);
  await assesta(page);
  assert.deepEqual([await aperta(page), await tira(page)], [true, false]);
  await (await dito(contesto, page, "#f .sh-t")).trascina([-30, -60, -90]);
  await page.waitForFunction(() => document.getElementById("f-t").scrollTop > 0, null, { timeout: 2000 });
  await contesto.close();
});

test("il gesto non si mangia i tocchi: un pulsante nel titolo scatta; dopo un trascinamento il clic non passa", async () => {
  const html = bottone("f") + foglio("f", CAMPI4).replace("Titolo f</h2>", 'Titolo f <button type="button" class="btn" id="nel">Aiuto</button></h2>');
  const { page, contesto } = await banco(html, misure(390));
  await page.evaluate(() => { window.premuti = 0; nel.addEventListener("click", () => premuti++); });
  await premi(page, "#apri-f");
  await page.locator("#nel").tap();
  assert.equal(await page.evaluate(() => premuti), 1);
  // fino a circa 15 px il browser manda il clic anche se intanto la finestra è stata trascinata
  await (await dito(contesto, page, "#nel")).trascina([14, 12], { sosta: 200 });
  assert.equal(await page.evaluate(() => premuti), 1, "il trascinamento non preme");
  await assesta(page);
  await page.locator("#nel").tap();
  assert.equal(await page.evaluate(() => premuti), 2, "il tocco dopo sì");
  await assesta(page);
  assert.ok(await aperta(page));
  await contesto.close();
});

test("afferrata mentre sta ancora entrando parte da dov'è, senza salti", async () => {
  const { page, contesto } = await banco(TIRO, misure(390));
  await page.locator("#apri-f").tap();
  // l'entrata ferma a un terzo della sua durata
  await page.evaluate(() => f.getAnimations().forEach((a) => { a.pause(); a.currentTime = 60; }));
  const prima = await cima(page);
  const d = await dito(contesto, page, "#f .sh-t");
  await d.giu();
  assert.equal(await cima(page), prima, "il solo tocco non la sposta");
  await d.muovi(11); // appena oltre la soglia
  assert.ok(Math.abs(await cima(page) - prima) < 2, `presa dov'era: ${await cima(page)} e ${prima}`);
  await d.muovi(50);
  assert.ok(Math.abs(await cima(page) - prima - 40) < 1, "poi segue il dito");
  await contesto.close();
});

test("chiusa o tolta da altri a metà del gesto: nessun errore, nessuno stile, riaperta è al suo posto", async () => {
  for (const [nome, via, prima] of [
    ["Esc", (page) => page.keyboard.press("Escape")],
    ["l'app", (page) => page.evaluate(() => f.close())],
    ["Esc durante la discesa di Safari", null, SENZA_OVERLAY],
    ["tolta", (page) => page.evaluate(() => { window.tolta = f; f.remove(); })],
  ]) {
    const { page, contesto, errori } = await banco(TIRO, misure(390), { prima });
    await page.evaluate(() => { window.chiusure = 0; f.addEventListener("close", () => chiusure++); });
    await premi(page, "#apri-f");
    const riposo = await cima(page);
    const d = await dito(contesto, page, "#f .sh-t");
    await d.giu();
    for (const y of [30, 200]) await d.muovi(y);
    if (via) {
      await via(page);
      await page.waitForTimeout(100);
      await d.muovi(220);
      await d.su();
    } else {
      await d.su();
      await page.keyboard.press("Escape");
    }
    await assesta(page);
    assert.deepEqual(errori, [], nome);
    if (nome === "tolta") assert.equal(await page.evaluate(() => tolta.getAttribute("style") || ""), "", nome);
    else {
      assert.deepEqual([await aperta(page), await stile(page), await page.evaluate(() => chiusure)], [false, "", 1], nome);
      await premi(page, "#apri-f");
      assert.deepEqual([await cima(page), await stile(page)], [riposo, ""], nome);
    }
    await contesto.close();
  }
});

test("chiusa e riaperta dall'app a metà del gesto o della discesa: resta aperta e al suo posto", async () => {
  for (const [nome, lasciata, prima] of [["col dito ancora giù", false], ["durante la discesa di Safari", true, SENZA_OVERLAY]]) {
    const { page, contesto, errori } = await banco(TIRO, misure(390), { prima });
    await premi(page, "#apri-f");
    const riposo = await cima(page);
    const d = await dito(contesto, page, "#f .sh-t");
    await d.giu();
    for (const y of [30, 200]) await d.muovi(y);
    if (lasciata) await d.su();
    await page.evaluate(() => { f.close(); f.showModal(); });
    await page.waitForTimeout(100);
    if (!lasciata) { await d.muovi(220); await d.su(); }
    await assesta(page);
    await assesta(page);
    assert.deepEqual([await aperta(page), await cima(page), await stile(page), errori], [true, riposo, "", []], nome);
    await contesto.close();
  }
});

test("dopo uno strappo il tocco successivo vale; un tocco che trema resta un tocco", async () => {
  const html = bottone("f") + foglio("f", CAMPI4).replace("Titolo f</h2>", 'Titolo f <button type="button" class="btn" id="nel">Aiuto</button></h2>');
  const { page, contesto } = await banco(html, misure(390));
  await page.evaluate(() => { window.premuti = 0; nel.addEventListener("click", () => premuti++); });
  await premi(page, "#apri-f");
  const d = await dito(contesto, page, "#nel");
  await d.giu();
  await d.muovi(3);
  await d.su();
  assert.equal(await page.evaluate(() => premuti), 1, "col tremolio");
  const b = await riquadro(page, "#apri-f");
  await (await dito(contesto, page, "#f .sh-t")).trascina([30, 200], { ms: 0 });
  await assesta(page);
  assert.equal(await aperta(page), false);
  await page.touchscreen.tap(b.x + b.w / 2, b.y + b.h / 2);
  await assesta(page);
  assert.equal(await aperta(page), true, "il primo tocco riapre");
  await contesto.close();
});

test("oltre un terzo, un tremolio al rilascio non la rimanda su; uno strappo in su sì", async () => {
  for (const [nome, indietro, resta] of [["tremolio", [321, 320, 319], false], ["rimandata su", [300, 270, 240], true]]) {
    const { page, contesto } = await banco(TIRO, misure(390));
    await premi(page, "#apri-f");
    assert.ok(indietro.at(-1) - 10 > await page.evaluate(() => f.offsetHeight / 3), "si lascia ancora oltre un terzo");
    const d = await dito(contesto, page, "#f .sh-t");
    // giù e fermo lì (la velocità di prima non conta più), poi indietro e via subito, un passo ogni 30 ms
    await d.trascina([40, ...Array(8).fill(320), ...indietro], { orari: true });
    await assesta(page);
    assert.equal(await aperta(page), resta, nome);
    await contesto.close();
  }
});

test("se scorre la finestra intera (schermo basso) niente gesto: il dito la scorre", async () => {
  const piede = annulla("f") + '<button type="button" class="btn">Salva e aggiungi un altro</button><button type="submit" class="btn pri">Salva movimento</button>';
  const { page, contesto } = await banco(bottone("f") + foglio("f", CAMPI4, { piede }).replace("Titolo f</h2>", "Modifica il movimento di cassa del gruppo</h2>"),
    misure(360, { viewport: { width: 360, height: 300 } }));
  await premi(page, "#apri-f");
  assert.ok(await page.evaluate(() => f.scrollHeight > f.clientHeight), "scorre tutta");
  assert.equal(await tira(page), false);
  await (await dito(contesto, page, "#f .sh-t")).trascina([-20, -40, -60]);
  await page.waitForFunction(() => f.scrollTop > 0, null, { timeout: 2000 });
  await (await dito(contesto, page, "#f .sh-t")).trascina([60, 200]);
  await assesta(page);
  assert.equal(await aperta(page), true);
  await contesto.close();
});

test("due dita ingrandiscono anche dal titolo e il foglio torna su; a pagina ingrandita il gesto non c'è", async () => {
  for (const trascinata of [false, true]) {
    const { page, contesto, errori } = await banco(TIRO, misure(390));
    await premi(page, "#apri-f");
    assert.equal(await page.locator("#f .sh-t").evaluate((t) => getComputedStyle(t).touchAction), "pinch-zoom");
    const riposo = await cima(page), b = await riquadro(page, "#f .sh-t"), cdp = await contesto.newCDPSession(page);
    let y = b.y + b.h / 2;
    const tocco = (type, ...x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x.map((x, id) => ({ x, y, id })) });
    const disegno = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    if (trascinata) {
      await tocco("touchStart", 120);
      for (const giu of [30, 50]) { y += giu; await tocco("touchMove", 120); }
      await disegno();
      assert.ok(await cima(page) > riposo, "intanto segue il dito");
    }
    await tocco("touchStart", 120, 250);
    for (let k = 1; k <= 8; k++) { await tocco("touchMove", 120 - k * 12, 250 + k * 12); await disegno(); }
    await tocco("touchEnd");
    await assesta(page);
    assert.ok(await page.evaluate(() => visualViewport.scale > 1.01), "ingrandita");
    assert.deepEqual([await aperta(page), await cima(page), await stile(page), errori], [true, riposo, "", []], `${trascinata}`);
    await page.waitForFunction(() => !f.hasAttribute("data-tira"), null, { timeout: 2000 });
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
    await page.waitForFunction(() => f.hasAttribute("data-tira"), null, { timeout: 2000 });
    await contesto.close();
  }
});

test("sopra il titolo c'è altro: la maniglia sta in cima alla finestra, si trascina da tutta la zona, non dai comandi", async () => {
  // «su»: una riga con un comando, un campo e del posto vuoto, con un margine sopra
  const su = '<div id="su" style="margin-top:20px;display:flex;gap:8px;align-items:center;padding:8px 24px"><button type="button" class="btn piccolo nudo" id="torna">Torna</button><input class="inp" id="filtro" aria-label="Filtro" style="width:100px"><span id="vuoto" style="flex:1;align-self:stretch"></span></div>';
  // la riga anche dentro un modulo suo, figlio della finestra come il titolo
  for (const [modulo, riga] of [['method="dialog"', su], ["", su], ["", `<form method="dialog">${su}</form>`]]) {
    const html = bottone("f") + foglio("f", campo("nome"), { modulo }).replace('<h2 class="sh-t"', riga + '<h2 class="sh-t"');
    const apriF = async () => {
      const r = await banco(html, misure(390));
      await r.page.evaluate(() => { window.premuti = 0; torna.addEventListener("click", () => premuti++); });
      await premi(r.page, "#apri-f");
      return r;
    };
    // dove comincia il dito, e se la finestra si chiude
    for (const [da, chiude] of [["#vuoto", true], ["#f .sh-t", true], ["margine", true], ["#torna", false], ["#filtro", false], ["#f .sh-body", false]]) {
      const { page, contesto, errori } = await apriF();
      const nome = `${modulo} ${riga === su ? "" : "con modulo suo "}${da}`;
      if (da === "#vuoto") {
        const q = await page.evaluate(() => {
          const b = getComputedStyle(f, "::before"), r = f.getBoundingClientRect(), t = torna.getBoundingClientRect();
          return { in: b.content !== "none", top: parseFloat(b.top), tocchi: b.pointerEvents, titolo: getComputedStyle(f.querySelector(".sh-t"), "::before").content,
            sotto: document.elementFromPoint(t.x + t.width / 2, t.y + 1).id,
            stile: [su, f.querySelector(".sh-t")].map((e) => [getComputedStyle(e).touchAction, getComputedStyle(e).userSelect]), campo: getComputedStyle(filtro).userSelect, cima: r.top };
        });
        assert.deepEqual([q.in, q.top, q.tocchi, q.titolo, q.sotto], [true, 8, "none", "none", "torna"], nome);
        if (riga === su) assert.deepEqual(q.stile, [["pan-x pinch-zoom", "none"], ["pinch-zoom", "none"]], nome);
        assert.notEqual(q.campo, "none", nome);
      }
      if (da === "margine") {
        // il margine sopra la riga, dove sta la maniglia
        await page.evaluate(() => { const r = f.getBoundingClientRect(); const x = document.createElement("i"); x.id = "punto"; x.style.cssText = `position:fixed;left:${r.left + r.width / 2 - 20}px;top:${r.top + 6}px;width:2px;height:8px;pointer-events:none`; f.append(x); });
      }
      const d = await dito(contesto, page, da === "margine" ? "#punto" : da);
      await d.trascina([30, 100], { orari: true });
      await assesta(page);
      assert.equal(await aperta(page), !chiude, nome);
      assert.deepEqual([await page.evaluate(() => premuti), errori], [0, []], nome);
      if (chiude) await premi(page, "#apri-f");
      { // anche il tocco dopo uno strappo vale
        await page.locator("#torna").tap();
        assert.equal(await page.evaluate(() => premuti), 1, `${nome}: il comando risponde`);
      }
      await contesto.close();
    }
  }
});

// ciò che sta sopra il titolo, dentro una finestra col dito
const SOPRA = async (riga, { modulo = 'method="dialog"', fuori = (x) => x, altro = "" } = {}) => {
  const r = await banco(fuori(bottone("f") + foglio("f", campo("nome", altro), { modulo }).replace('<h2 class="sh-t"', riga + '<h2 class="sh-t"')), misure(390));
  await premi(r.page, "#apri-f");
  return r;
};
// il dito su #s, di (dx, dy) a passi
const striscia = async (contesto, page, dx, dy, dove = "#s") => {
  const d = await dito(contesto, page, dove);
  await d.giu();
  for (let i = 1; i <= 8; i++) await d.muovi(dy * i / 8, dx * i / 8);
  await d.su();
  await assesta(page);
};
const VOCI = "<p>avvertenza</p>".repeat(12);
const SCORRE = `<div id="s" style="max-height:90px;overflow:auto;padding:20px 20px 0">${VOCI}</div>`;

test("sopra il titolo ciò che scorre in giù resta al dito e non trascina la finestra", async () => {
  const casi = [
    ["riquadro", SCORRE],
    ["riquadro dentro un div", `<div style="padding:8px">${SCORRE}</div>`],
    ["testo dentro il riquadro", SCORRE.replace("<p>", '<p id="p">'), "#p"],
    ["testo dentro un riquadro dentro due div", `<div style="padding:8px"><div>${SCORRE.replace("<p>", '<p id="p">')}</div></div>`, "#p"],
    ["campo di testo dentro un div", `<div style="padding:8px"><textarea class="inp" id="s" aria-label="Note" style="height:90px;resize:none">${"riga\n".repeat(20)}</textarea></div>`],
    ["pulsante di un elenco dentro un div", `<div style="padding:8px"><div id="s" style="max-height:120px;overflow:auto">${'<button type="button" class="btn" style="display:block;width:100%">voce</button>'.repeat(9)}</div></div>`, "#s>:first-child"],
    ["campo di testo", `<textarea class="inp" id="s" aria-label="Note" style="height:90px;resize:none">${"riga\n".repeat(20)}</textarea>`],
    ["elenco di pulsanti", `<div id="s" style="max-height:120px;overflow:auto;padding:20px 20px 0">${'<button type="button" class="btn" style="display:block;width:100%">voce</button>'.repeat(9)}</div>`],
    ["riempito dopo l'apertura", '<div id="s" style="max-height:90px;min-height:60px;overflow:auto;padding:20px 20px 0"></div>', "#s", VOCI],
  ];
  for (const modulo of ['method="dialog"', ""]) {
    for (const [nome, riga, da = "#s", poi] of casi) {
      const { page, contesto, errori } = await SOPRA(riga, { modulo });
      if (poi) await page.evaluate((h) => { s.innerHTML = h; }, poi);
      const riposo = await cima(page);
      await striscia(contesto, page, 0, -64, da);
      assert.ok(await page.evaluate(() => s.scrollTop > 0), `${nome} ${modulo}: scorre`);
      await page.evaluate(() => { s.scrollTop = 0; });
      await striscia(contesto, page, 0, 320, da);
      assert.deepEqual([await aperta(page), await cima(page), errori], [true, riposo, []], `${nome} ${modulo}: in giù non trascina`);
      await contesto.close();
    }
  }
});

test("sopra il titolo di lato scorre anche partendo da testo o foto; in giù il resto trascina ancora", async () => {
  const foto = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='80'%3E%3Crect fill='teal' width='200' height='80'/%3E%3C/svg%3E";
  const fila = (voce) => `<div style="padding-top:20px"><div id="s" style="display:flex;overflow-x:auto">${voce.repeat(6)}</div></div>`;
  const casi = [
    ["testi", fila('<p style="flex:none;width:200px;margin:0;padding:16px 0">voce</p>')],
    ["foto", fila(`<img style="flex:none;width:200px;height:80px" src="${foto}" alt="Foto">`)],
    ["pulsanti", fila('<button type="button" class="btn" style="flex:none;width:200px">voce</button>')],
  ];
  for (const [nome, riga] of casi) {
    const { page, contesto, errori } = await SOPRA(riga);
    const riposo = await cima(page);
    await striscia(contesto, page, -96, 0);
    assert.ok(await page.evaluate(() => s.scrollLeft > 0), `${nome}: scorre di lato`);
    assert.deepEqual([await aperta(page), await cima(page), errori], [true, riposo, []], nome);
    if (nome !== "pulsanti") {
      await striscia(contesto, page, 0, 320);
      assert.equal(await aperta(page), false, `${nome}: in giù chiude`);
    }
    await contesto.close();
  }
  // testo fermo: di lato non fa niente, il tocco dopo vale, e in giù trascina
  const { page, contesto, errori } = await SOPRA('<p id="s" style="margin:0;padding:24px">Passo uno di tre</p><button type="button" class="btn" id="torna">Torna</button>', { modulo: "" });
  await page.evaluate(() => { window.premuti = 0; torna.addEventListener("click", () => premuti++); });
  await (await dito(contesto, page, "#s")).trascina([0], { ms: 0 });
  await striscia(contesto, page, -96, 0);
  await page.locator("#torna").tap();
  assert.deepEqual([await aperta(page), await page.evaluate(() => premuti)], [true, 1]);
  await striscia(contesto, page, 0, 320);
  assert.deepEqual([await aperta(page), errori], [false, []]);
  await contesto.close();
});

test("un riquadro scritto in un pezzo sopra il titolo è una superficie a parte: da lì non si trascina", async () => {
  const { page, contesto, errori } = await SOPRA('<div><button type="button" class="btn" popovertarget="r">Guida</button><div class="riquadro" popover id="r"><p id="s">Testo della guida</p><p>Altro</p></div></div>');
  await page.locator("[popovertarget]").tap();
  await assesta(page);
  const riposo = await cima(page);
  await striscia(contesto, page, 0, 320);
  assert.deepEqual([await aperta(page), await cima(page), errori], [true, riposo, []]);
  await contesto.close();
});

test("sopra il titolo conta solo ciò che sta nella finestra: un contenitore della pagina col tabindex non è un comando", async () => {
  // con autofocus la finestra non ha il suo tabindex: salendo si arriverebbe a quello di fuori
  const { page, contesto, errori } = await SOPRA('<p id="s" style="margin:0;padding:24px">Passo uno di tre</p>', { altro: "autofocus", fuori: (x) => `<main tabindex="-1">${x}</main>` });
  await striscia(contesto, page, 0, 320);
  assert.deepEqual([await aperta(page), errori], [false, []]);
  await contesto.close();
});

test("ciò che stava sopra il titolo e l'app porta fuori dalla finestra si tocca senza errori", async () => {
  const { page, contesto, errori } = await SOPRA('<p id="s" style="margin:0;padding:24px">Passo</p>');
  await page.evaluate(() => { document.body.prepend(s); f.close(); });
  await assesta(page);
  await striscia(contesto, page, 0, -64);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("di lato si annulla come prima dal titolo e nel menu a foglio, non da ciò che sta sopra il titolo", async () => {
  const voci = '<button type="button" class="menu-v">Voce</button>'.repeat(3);
  const { page, contesto, errori } = await banco(bottone("f") + foglio("f", campo("nome")).replace('<h2 class="sh-t"', '<p id="s" style="margin:0;padding:24px">Passo</p><h2 class="sh-t"')
    + `<button type="button" class="btn" id="apri-m" popovertarget="m">Menu</button><dialog class="menu" id="m" popover aria-label="Menu">${voci}</dialog>`, misure(390));
  await page.evaluate(() => { window.annullati = []; addEventListener("touchmove", (e) => annullati.push(e.defaultPrevented)); });
  for (const [apri, dove, annullato] of [["#apri-f", "#f .sh-t", true], ["#apri-f", "#s", false], ["#apri-m", "#m .menu-v:first-child", true]]) {
    if (apri === "#apri-m") { await page.evaluate(() => f.close()); await assesta(page); }
    if (!(await page.evaluate((d) => document.querySelector(d).checkVisibility(), dove))) await premi(page, apri);
    await page.evaluate(() => { annullati.length = 0; });
    await striscia(contesto, page, -96, 0, dove);
    const visti = await page.evaluate(() => annullati);
    assert.ok(visti.length, `${dove}: il dito si è mosso`);
    assert.equal(visti.at(-1), annullato, `${dove}: ${visti}`);
  }
  assert.deepEqual(errori, []);
  await contesto.close();
});
