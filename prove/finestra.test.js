// Finestra: apertura, forma, testo scritto, tocco fuori, fuoco, contenuto alto, tastiera del telefono.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, esamina, senzaConteggio } = require("./aiuto");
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
