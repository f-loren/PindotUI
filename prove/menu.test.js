// Menu: riquadro col mouse e la tastiera, foglio dal basso col dito, tasto destro, pressione lunga, voci, window.menu.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, dito, esamina, senzaConteggio } = require("./aiuto");
const { chromium } = require(process.env.PW || "playwright");

const PAGINA = "campionario/pezzi/menu.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const tre = (id, altro = "") => `<button type="button" class="riga-menu" id="c-${id}" popovertarget="${id}" aria-haspopup="menu" aria-label="Altre azioni: ${id}" ${altro}><svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#ellipsis"/></svg></button>`;
const menu = (id, dentro) => `<dialog class="menu" id="${id}" popover aria-label="Azioni su ${id}">${dentro}</dialog>`;
const v = (testo, altro = "") => `<button type="button" class="menu-v" ${altro}>${testo}</button>`;
const BANCO = `
  <div class="card">
    <div class="drow" data-menu="m1" id="riga"><div class="drow-t" id="testo">Verbale di gennaio</div>${tre("m1")}</div>
    <a class="trow" href="#aperta" data-menu="m2" id="link"><span class="trow-tx"><span class="trow-t">Riga che si tocca</span></span></a>
    <div class="drow" data-menu="m1"><input class="inp" id="campo" aria-label="Nome" value="abc"></div>
  </div>
  <p id="fuori">Un testo senza menu</p>
  ${menu("m1", `<p class="menu-t" aria-hidden="true">Verbale</p>
    <a class="menu-v" href="#apri">Apri</a>${v("Rinomina")}${v("Spenta", "disabled")}${v("Solo soci", 'aria-disabled="true"')}${v("Sposta")}${v("Stampa")}
    <form action="#invio" id="modulo"><button class="menu-v">Archivia</button></form>
    <form action="#invio" id="elimina"><button class="menu-v pericolo" data-conferma="Sì, elimina">Elimina</button></form>`)}
  ${menu("m2", v("Primo") + v("Secondo"))}
  <dialog id="finestra" aria-label="Finestra" style="min-width:var(--larghezza-pannello);min-height:var(--larghezza-pannello)">${tre("m3")}${menu("m3", v("Voce"))}</dialog>`;

// Il banco: il main con i casi, e la conta di ciò che l'app sentirebbe
async function banco(opzioni = misure(1440), html = BANCO, hash = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + hash), opzioni);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.scatti = [];
    document.querySelector("main").addEventListener("click", (e) => { const b = e.target.closest(".menu-v, .trow"); if (b) window.scatti.push(b.textContent.trim()); });
    document.addEventListener("submit", (e) => { e.preventDefault(); window.scatti.push("inviato " + e.target.id); });
  }, html);
  return r;
}
const tel = (altro) => misure(390, altro);
const stato = (page, id = "m1") => page.locator(`#${id}`).evaluate((m) => ({
  aperto: m.open || m.matches(":popover-open"), foglio: m.matches(":modal"), ruolo: m.getAttribute("role"),
  voci: [...m.querySelectorAll(".menu-v")].map((x) => x.getAttribute("role")),
}));
const fuoco = (page) => page.evaluate(() => {
  const e = document.activeElement;
  return e.id || (e.matches(".menu-v") ? e.textContent.trim() : e.tagName);
});
const scatti = (page) => page.evaluate(() => window.scatti);
const un_attimo = (page, ms = 60) => page.waitForTimeout(ms);
const rett = (page, s) => page.locator(s).evaluate((e) => { const r = e.getBoundingClientRect(); return { l: e.offsetLeft, t: e.offsetTop, r: e.offsetLeft + e.offsetWidth, b: e.offsetTop + e.offsetHeight, w: e.offsetWidth, h: e.offsetHeight, rl: r.left, rt: r.top, rr: r.right, rb: r.bottom }; });

// ciò che Chrome su Android manda alla pressione lunga (l'emulazione non lo fa)
const contextmenu = (page, sel) => page.locator(sel).evaluate((e) => !e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 })));

test("senza script il popover del browser apre il menu, e le voci sono comandi veri", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), tel({ javaScriptEnabled: false }));
  await page.locator('.riga-menu[popovertarget="m-verbale"]').tap();
  assert.ok(await page.locator("#m-verbale .menu-v").first().isVisible());
  assert.deepEqual(await page.locator("#m-verbale .menu-v").evaluateAll((l) => l.map((x) => x.tagName)), ["A", "BUTTON", "BUTTON", "BUTTON", "BUTTON"]);
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#m-verbale").isHidden());
  await contesto.close();
});

test("col mouse: riquadro accanto al ⋯, ruoli di menu, fuoco sul menu, secondo clic chiude, clic fuori chiude", async () => {
  const { page, contesto } = await banco();
  await page.locator("#c-m1").click();
  await un_attimo(page, 250);
  const s = await stato(page);
  assert.deepEqual([s.aperto, s.foglio, s.ruolo, new Set(s.voci).size, s.voci[0]], [true, false, "menu", 1, "menuitem"]);
  const [c, m] = [await rett(page, "#c-m1"), await rett(page, "#m1")];
  assert.ok(Math.abs(m.t - (c.rb + 4)) <= 1 && Math.abs(m.l - c.rl) <= 1, `accanto al comando: ${JSON.stringify([c, m])}`);
  assert.equal(await page.locator("#m1").evaluate((e) => getComputedStyle(e).transformOrigin), "0px 0px", "nasce dall'angolo del comando");
  assert.equal(await fuoco(page), "m1");
  assert.equal(await page.locator("#m1 .menu-v").first().evaluate((e) => getComputedStyle(e).backgroundColor), "rgba(0, 0, 0, 0)", "nessuna voce scelta");
  assert.equal(await page.locator("#c-m1").getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator("#m1 .menu-t").isVisible(), false, "il titolo è del foglio");
  await page.locator("#m1 .menu-v").nth(1).hover();
  assert.equal(await fuoco(page), "Rinomina");
  await page.locator("#c-m1").click();
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, false);
  assert.equal(await page.locator("#c-m1").getAttribute("aria-expanded"), "false");
  await page.locator("#c-m1").click();
  await page.locator("#fuori").click();
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, false);
  assert.equal(await page.locator("#c-m1").getAttribute("aria-expanded"), "false");
  await page.locator("#c-m1").click();
  await page.locator("#campo").click();
  await un_attimo(page);
  assert.deepEqual([(await stato(page)).aperto, await fuoco(page)], [false, "campo"], "il menu non ruba il fuoco al campo");
  await contesto.close();
});

test("da tastiera: prima voce senza animazione, frecce, Inizio, Fine, lettere; Esc torna al ⋯, Tab prosegue", async () => {
  const { page, contesto, errori } = await banco();
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  assert.equal(await fuoco(page), "Apri");
  assert.equal(await page.locator("#m1").evaluate((e) => e.getAnimations().length), 0, "da tastiera non si muove");
  const premi = async (k, atteso) => { await page.keyboard.press(k); assert.equal(await fuoco(page), atteso, k); };
  await premi("ArrowDown", "Rinomina");
  await premi("ArrowDown", "Solo soci"); // la spenta con disabled si salta, l'altra si annuncia
  await premi("End", "Elimina");
  await premi("ArrowDown", "Apri");
  await premi("ArrowUp", "Elimina");
  await premi("Home", "Apri");
  await premi("s", "Solo soci");
  await premi("s", "Sposta"); // lettera ripetuta: la successiva
  await premi("s", "Stampa");
  await premi("s", "Solo soci");
  await page.waitForTimeout(800);
  await page.keyboard.type("st"); // più lettere
  assert.equal(await fuoco(page), "Stampa");
  await page.waitForTimeout(800);
  await premi("ArrowUp", "Sposta");
  await premi("ArrowUp", "Solo soci");
  await page.keyboard.press("Enter");
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, true, "la voce spenta non scatta");
  assert.deepEqual(await scatti(page), []);
  await premi("Escape", "c-m1");
  assert.equal((await stato(page)).aperto, false);
  assert.equal(await page.locator("#c-m1").getAttribute("aria-expanded"), "false");
  const nomi = () => page.locator(".etichetta").allTextContents();
  await un_attimo(page);
  assert.deepEqual(await nomi(), ["Altre azioni: m1"], "tornando sul ⋯ si vede il nome");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.equal((await stato(page)).aperto, false);
  assert.equal(await fuoco(page), "link");
  await un_attimo(page);
  assert.deepEqual([await nomi(), errori], [[], []]);
  await contesto.close();
});

test("in un menu Spazio vale sui collegamenti, e Invio tenuto giù non sceglie", async () => {
  const { page, contesto } = await banco();
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  assert.deepEqual(await scatti(page), ["Apri"], "solo la prima pressione, non la ripetizione");
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, false);
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.down("Enter"); // su «Rinomina»: il menu si chiude e il fuoco torna al ⋯
  await un_attimo(page);
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, false, "la ripetizione sul ⋯ non lo riapre");
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  await page.evaluate(() => { window.scatti = []; history.replaceState(null, "", location.pathname); }); // senza navigare: un salto all'ancora può togliere il fuoco
  await page.keyboard.press(" ");
  await un_attimo(page);
  assert.deepEqual(await scatti(page), ["Apri"]);
  assert.equal(await page.evaluate(() => location.hash), "#apri");
  await page.evaluate(() => history.replaceState(null, "", location.pathname));
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.down(" "); // su «Apri»: il menu si chiude e il fuoco torna al ⋯
  await un_attimo(page);
  await page.keyboard.down(" ");
  await page.keyboard.up(" ");
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, false, "Spazio tenuto giù: la ripetizione sul ⋯ non lo riapre");
  await page.locator("#campo").fill("");
  await page.keyboard.down(" ");
  await page.keyboard.down(" ");
  await page.keyboard.up(" ");
  assert.equal(await page.locator("#campo").inputValue(), "  ", "in un campo le ripetizioni scrivono");
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  await page.evaluate(() => { window.scatti = []; document.querySelector("#m1 a.menu-v").dataset.conferma = "Sì, apri"; });
  await page.keyboard.down(" "); // arma
  await page.keyboard.down(" "); // la ripetizione non conferma
  await page.keyboard.up(" ");
  await un_attimo(page);
  assert.deepEqual([await scatti(page), (await stato(page)).aperto], [[], true]);
  await contesto.close();
});

test("vicino ai bordi resta dentro, sale se sotto non ci sta, scorre se è più alto dello schermo", async () => {
  const lungo = menu("alto", Array.from({ length: 30 }, (_, i) => v("Voce " + i)).join(""));
  const parola = menu("largo", v("Precipitevolissimevolmente".repeat(4)) + v("Un testo molto lungo che non sta in una riga sola del menu"));
  const angolo = (id, css) => `<div style="position:fixed;${css}">${tre(id)}</div>`;
  const html = angolo("m1", "right:0;bottom:0") + angolo("m2", "left:0;bottom:0") + angolo("alto", "left:0;top:50%") + angolo("largo", "right:0;top:0") + menu("m1", v("A") + v("B")) + menu("m2", v("A")) + lungo + parola;
  const { page, contesto } = await banco(misure(900, { viewport: { width: 900, height: 500 }, hasTouch: false, isMobile: false }), html);
  for (const id of ["m1", "m2", "alto", "largo"]) {
    await page.locator(`#c-${id}`).click();
    const [c, m] = [await rett(page, `#c-${id}`), await rett(page, `#${id}`)];
    assert.ok(m.l >= 8 && m.t >= 8 && m.r <= 892 && m.b <= 492, `${id} dentro: ${JSON.stringify(m)}`);
    if (id === "m1" || id === "m2") assert.ok(m.b <= c.rt, `${id} sopra il comando`);
    if (id === "alto") assert.ok(await page.locator("#alto").evaluate((e) => e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY === "auto"), "scorre");
    if (id === "largo") assert.ok(await page.locator("#largo").evaluate((e) => e.scrollWidth <= e.clientWidth && e.offsetWidth <= 320), "niente di lato");
    await page.keyboard.press("Escape");
  }
  await page.locator("#c-alto").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  const [u, box] = [await rett(page, "#alto .menu-v:last-child"), await rett(page, "#alto")];
  assert.ok(u.rb <= box.rb + 1, "l'ultima voce si vede");
  // una domanda lunga allunga il menu contro il bordo: resta dentro, e il pulsante copre il posto di prima
  await page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, angolo("m1", "right:0;top:50%") + menu("m1", v("A") + v("B") + v("C") + v("D") + v("E") + v("Elimina", 'data-conferma="Sì, elimina il verbale e tutti i suoi allegati"')));
  await page.locator("#c-m1").click();
  await un_attimo(page, 250);
  const b = await page.locator("#m1 .menu-v").last().boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await un_attimo(page, 100);
  const [m, ora] = [await rett(page, "#m1"), await page.locator("#m1 .menu-v.conferma").boundingBox()];
  assert.ok(ora.height > b.height && m.r <= 892 && m.b <= 492, JSON.stringify([m, ora]));
  assert.ok(ora.x <= b.x && ora.y <= b.y && ora.x + ora.width >= b.x + b.width && ora.y + ora.height >= b.y + b.height - 1, JSON.stringify([b, ora]));
  await contesto.close();
});

test("tasto destro: al punto sull'oggetto; altrove, nei campi e sul testo selezionato resta quello del browser", async () => {
  const { page, contesto } = await banco();
  await page.evaluate(() => document.addEventListener("contextmenu", (e) => { window.fermato = e.defaultPrevented; }));
  const destro = async (sel, dx = 30) => { const b = await page.locator(sel).boundingBox(); const p = { x: b.x + dx, y: b.y + b.height / 2 }; await page.evaluate(() => { window.fermato = null; }); await page.mouse.click(p.x, p.y, { button: "right" }); return p; };
  // WebKit e Firefox chiudono al rilascio un popover nato a tasto giù, se il rilascio non va a lui
  await page.evaluate(() => { const m = document.getElementById("m1"); m.addEventListener("pointerup", () => { window.suAlMenu = true; }); });
  const p = await destro("#testo");
  await un_attimo(page, 250);
  assert.equal(await page.evaluate(() => window.suAlMenu), true, "il rilascio va al menu");
  // a tasto ancora giù la voce sotto il puntatore si evidenzia, e lasciarlo lì non la sceglie
  await page.keyboard.press("Escape");
  await page.mouse.move(p.x, p.y);
  await page.mouse.down({ button: "right" });
  await un_attimo(page, 250);
  const voce = await page.locator("#m1 .menu-v").nth(1).boundingBox();
  await page.mouse.move(voce.x + voce.width / 2, voce.y + voce.height / 2, { steps: 4 });
  assert.equal(await fuoco(page), "Rinomina");
  await page.mouse.up({ button: "right" });
  assert.deepEqual([(await stato(page)).aperto, await page.evaluate(() => window.scatti)], [true, []]);
  assert.equal(await page.evaluate(() => window.fermato), true);
  assert.equal((await stato(page)).aperto, true, "resta aperto anche dopo il rilascio");
  const m = await rett(page, "#m1");
  assert.ok(Math.abs(m.l - p.x) <= 1 && Math.abs(m.t - p.y) <= 1, "al punto del mouse");
  assert.equal(await page.evaluate(() => document.getElementById("m1").pindotDa.id), "c-m1", "la riga non prende il fuoco: vale il suo ⋯");
  const q = await destro("#testo", 8);
  await un_attimo(page, 250);
  assert.equal((await stato(page)).aperto, true, "un secondo tasto destro lo sposta, non lo chiude");
  assert.ok(Math.abs((await rett(page, "#m1")).l - q.x) <= 1);
  await page.keyboard.press("Escape");
  await destro("#testo");
  await destro("#link");
  await un_attimo(page);
  assert.deepEqual([(await stato(page)).aperto, (await stato(page, "m2")).aperto], [false, true], "uno alla volta");
  await page.keyboard.press("Escape");
  await destro("#fuori");
  assert.equal(await page.evaluate(() => window.fermato), false);
  await destro("#campo");
  assert.equal(await page.evaluate(() => window.fermato), false);
  assert.equal((await stato(page)).aperto, false);
  await page.evaluate(() => getSelection().selectAllChildren(document.getElementById("testo")));
  await destro("#testo", 10);
  assert.equal(await page.evaluate(() => window.fermato), false, "testo selezionato sotto il puntatore");
  await destro("#c-m1", 10);
  assert.equal(await page.evaluate(() => window.fermato), true, "selezione altrove: menu dell'oggetto");
  await contesto.close();
});

// pagina appena aperta: col mouse già usato il ⋯ non risulterebbe comunque :focus-visible, e la prova non cadrebbe mai
test("tasto destro e clic fuori: il ⋯ riprende il fuoco senza anello e senza nome", async () => {
  const { page, contesto } = await banco();
  await page.locator("#testo").click({ button: "right" });
  await un_attimo(page, 250);
  await page.mouse.click(3, 480);
  await un_attimo(page, 250);
  assert.equal((await stato(page)).aperto, false);
  assert.equal(await page.locator(".etichetta").count(), 0);
  assert.equal(await page.locator("#c-m1").evaluate((e) => e.matches(":focus-visible")), false);
  await contesto.close();
});

test("tasto Menu e Maiusc+F10: menu accanto all'oggetto sulla prima voce, Esc torna da dove si era", async () => {
  const { page, contesto } = await banco();
  for (const tasto of ["ContextMenu", "Shift+F10"]) {
    await page.locator("#link").focus();
    await page.keyboard.press(tasto);
    assert.equal(await fuoco(page), "Primo", tasto);
    const [l, m] = [await rett(page, "#link"), await rett(page, "#m2")];
    assert.ok(Math.abs(m.t - (l.rb + 4)) <= 1, "accanto all'oggetto");
    await page.keyboard.press("Escape");
    assert.equal(await fuoco(page), "link");
  }
  // sul Mac il browser non manda «contextmenu» coi tasti: basta il tasto
  await page.locator("#link").focus();
  await page.locator("#link").evaluate((e) => e.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true, cancelable: true })));
  assert.equal(await fuoco(page), "Primo");
  await page.keyboard.press("Escape");
  await page.locator("#c-m1").focus(); // il fuoco dentro un oggetto che non lo prende
  await page.keyboard.press("Shift+F10");
  assert.equal(await fuoco(page), "Apri");
  await page.keyboard.press("Escape");
  assert.equal(await fuoco(page), "c-m1");
  await contesto.close();
});

test("col dito: foglio dal basso senza ruoli di menu, voci da 56, il tocco fuori chiude e non passa sotto", async () => {
  const { page, contesto } = await banco(tel());
  await page.evaluate(() => { document.getElementById("fuori").addEventListener("click", () => window.scatti.push("sotto")); document.getElementById("link").addEventListener("click", () => window.scatti.push("sotto")); });
  await page.locator("#c-m1").tap();
  await un_attimo(page, 500);
  const s = await stato(page);
  assert.deepEqual([s.aperto, s.foglio, s.ruolo, s.voci.every((r) => r === null)], [true, true, null, true]);
  assert.equal(await fuoco(page), "m1", "nessuna voce col fuoco");
  assert.ok(await page.locator("#m1 .menu-t").isVisible());
  const m = await rett(page, "#m1");
  assert.deepEqual([m.rl, Math.round(m.rr), Math.round(m.rb)], [0, 390, 844]);
  assert.ok((await page.locator("#m1 .menu-v").evaluateAll((l) => l.map((x) => x.offsetHeight))).every((h) => h >= 56));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "hidden");
  const cdp = await contesto.newCDPSession(page);
  const sotto = () => page.locator("#m1").evaluate((e) => parseFloat(getComputedStyle(e).paddingBottom));
  const prima = await sotto();
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: 34 } });
  assert.equal(await sotto(), prima + 34, "zona sicura in basso");
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
  const l = await page.locator("#link").boundingBox();
  assert.ok(l.y + l.height < m.rt, "la riga sta sopra il foglio");
  await page.touchscreen.tap(l.x + 100, l.y + l.height / 2);
  await un_attimo(page, 100);
  assert.equal((await stato(page)).aperto, false);
  assert.deepEqual(await scatti(page), [], "il tocco non passa sotto");
  assert.equal(await fuoco(page), "c-m1");
  await page.locator("#c-m1").tap();
  await page.keyboard.press("Escape"); // Indietro di Android è la stessa richiesta di chiusura
  await un_attimo(page);
  assert.equal((await stato(page)).aperto, false);
  await contesto.close();
});

test("il foglio entra dal basso ed esce più in fretta; con «movimento ridotto» solo dissolvenza; il riquadro in fretta", async () => {
  const durate = (page, id) => page.locator(`#${id}`).evaluate((m) => m.getAnimations().filter((a) => a.transitionProperty === "transform" || a.transitionProperty === "opacity").map((a) => `${a.transitionProperty} ${a.effect.getTiming().duration}`).sort());
  let r = await banco(tel());
  await r.page.locator("#c-m1").tap();
  assert.deepEqual(await durate(r.page, "m1"), ["transform 400"]);
  await un_attimo(r.page, 500);
  await r.page.keyboard.press("Escape");
  assert.deepEqual(await durate(r.page, "m1"), ["transform 240"]);
  await r.contesto.close();
  r = await banco(tel({ reducedMotion: "reduce" }));
  await r.page.locator("#c-m1").tap();
  assert.deepEqual(await durate(r.page, "m1"), ["opacity 400"]);
  await r.contesto.close();
  r = await banco();
  await r.page.locator("#c-m1").click();
  assert.deepEqual(await durate(r.page, "m1"), ["opacity 160", "transform 160"]);
  await r.page.keyboard.press("Escape");
  assert.equal(await r.page.locator("#m1").isVisible(), false, "il riquadro se ne va subito");
  await r.contesto.close();
  r = await banco(misure(1440, { reducedMotion: "reduce" }));
  await r.page.locator("#c-m1").click();
  assert.deepEqual(await durate(r.page, "m1"), ["opacity 160"]);
  await r.contesto.close();
});

test("pressione lunga: apre il foglio, il rilascio non fa scattare niente; il movimento la annulla", async () => {
  const { page, contesto } = await banco(tel());
  const d = await dito(contesto, page, "#link");
  await d.giu();
  await page.waitForTimeout(300);
  assert.equal((await stato(page, "m2")).aperto, false, "prima dei 450 ms niente");
  await page.waitForTimeout(350);
  assert.equal((await stato(page, "m2")).foglio, true);
  await d.su();
  await un_attimo(page, 100);
  assert.deepEqual(await scatti(page), []);
  assert.equal(await page.evaluate(() => location.hash), "");
  assert.equal((await stato(page, "m2")).aperto, true);
  assert.equal(await page.locator("#link").evaluate((e) => getComputedStyle(e).userSelect), "none");
  assert.equal(await contextmenu(page, "#m2 .menu-v >> nth=0"), false, "rilasciato il dito, sulle voci torna il menu del browser");
  await page.keyboard.press("Escape");
  await un_attimo(page);
  assert.equal(await fuoco(page), "link", "il fuoco va all'oggetto, anche se prima non l'aveva nessuno");
  await d.giu();
  await d.muovi(30);
  await page.waitForTimeout(600);
  await d.su();
  assert.equal((await stato(page, "m2")).aperto, false);
  await page.locator("#link").tap(); // il tocco breve resta l'azione della riga
  assert.equal(await page.evaluate(() => location.hash), "#aperta");
  await contesto.close();
});

test("pressione lunga su Android: con «contextmenu» prima o dopo, un'apertura sola", async () => {
  const { page, contesto } = await banco(tel());
  await page.evaluate(() => { window.aperture = 0; const m = document.getElementById("m2"), apri = m.showModal; m.showModal = function () { window.aperture++; apri.call(m); }; });
  const d = await dito(contesto, page, "#link");
  await d.giu(); // dopo il conto
  await page.waitForTimeout(550);
  assert.equal(await contextmenu(page, "#link"), true, "il menu del browser non compare");
  assert.equal(await contextmenu(page, "#m2"), true, "nemmeno sopra il foglio");
  await d.su();
  await un_attimo(page, 100);
  assert.equal(await page.evaluate(() => window.aperture), 1);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { window.aperture = 0; });
  await d.giu(); // prima del conto
  await page.waitForTimeout(100);
  assert.equal(await contextmenu(page, "#link"), true);
  await page.waitForTimeout(550);
  await d.su();
  await un_attimo(page, 100);
  assert.deepEqual(await page.evaluate(() => [window.aperture, window.scatti]), [1, []]);
  await contesto.close();
});

test("la pressione lunga sul ⋯ dentro l'oggetto ne mostra il nome, senza aprire il menu", async () => {
  const { page, contesto } = await banco(tel());
  const d = await dito(contesto, page, "#c-m1");
  await d.giu();
  await page.waitForTimeout(650);
  assert.equal(await contextmenu(page, "#c-m1"), true);
  await d.su();
  await un_attimo(page, 100);
  assert.equal((await stato(page)).aperto, false);
  assert.equal(await page.locator(".etichetta").textContent(), "Altre azioni: m1");
  // senza un svg dentro non è un comando a icona, né per il nome né per il menu: la pressione lunga apre il menu della riga
  await page.evaluate(() => { document.querySelector("#c-m1 svg").outerHTML = '<i style="width:20px;height:20px;background:currentColor"></i>'; });
  await d.giu();
  await page.waitForTimeout(650);
  assert.equal((await stato(page)).foglio, true, "col dito ancora giù");
  await d.su();
  await un_attimo(page, 100);
  await contesto.close();
});

test("una voce che invia un modulo: parte, anche se l'app lo ferma, e il menu si chiude; la conferma lo tiene aperto", async () => {
  for (const opzioni of [misure(1440), tel()]) {
    const { page, contesto } = await banco(opzioni);
    const tocca = (l) => opzioni.hasTouch ? l.tap() : l.click();
    await tocca(page.locator("#c-m1"));
    await tocca(page.locator("#m1 #modulo .menu-v"));
    await un_attimo(page);
    assert.deepEqual(await scatti(page), ["Archivia", "inviato modulo"]);
    assert.equal((await stato(page)).aperto, false);
    await page.evaluate(() => { window.scatti = []; });
    await tocca(page.locator("#c-m1"));
    await tocca(page.locator("#elimina .menu-v"));
    await un_attimo(page, 100);
    assert.equal((await stato(page)).aperto, true);
    assert.equal((await page.locator("#elimina .menu-v").textContent()).trim(), "Sì, elimina");
    assert.deepEqual(await scatti(page), []);
    assert.equal(await page.locator("#elimina .menu-v").evaluate((e) => getComputedStyle(e).backgroundColor), "rgb(179, 38, 30)");
    await page.waitForTimeout(500); // prima, un secondo tocco conta come doppio
    await tocca(page.locator("#elimina .menu-v"));
    await un_attimo(page);
    assert.deepEqual(await scatti(page), ["Elimina", "inviato elimina"]);
    assert.equal((await stato(page)).aperto, false);
    await page.evaluate((html) => { window.scatti = []; document.getElementById("m1").insertAdjacentHTML("afterbegin", html); }, v("Svuota", 'data-conferma="Sì, svuota"'));
    const svuota = page.locator("#m1 .menu-v").first();
    await tocca(page.locator("#c-m1"));
    await tocca(svuota);
    await un_attimo(page, 500); // sotto, un secondo tocco conta come doppio e non conferma
    assert.deepEqual([(await stato(page)).aperto, await scatti(page)], [true, []]);
    await tocca(svuota);
    await un_attimo(page);
    assert.deepEqual([(await stato(page)).aperto, await scatti(page)], [false, ["Svuota"]]);
    await contesto.close();
  }
});

test("una voce con data-foglio chiude il menu prima, non ruba il fuoco alla finestra e lascia pindotDa", async () => {
  for (const opzioni of [misure(1440), tel()]) {
    const { page, contesto } = await banco(opzioni, `${tre("m1")}${menu("m1", v("Modifica", 'data-foglio="f"') + v("Rinomina"))}<dialog id="f" aria-label="Modifica"><form><input id="dentro" aria-label="Nome"></form></dialog><input id="altro" aria-label="Altro">`);
    await page.evaluate(() => document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-foglio]");
      if (b) { const m = b.closest("dialog.menu"); window.visto = [m.open || m.matches(":popover-open"), m.pindotDa.id]; document.getElementById("f").showModal(); }
      else if (e.target.textContent === "Rinomina") document.getElementById("altro").focus();
    }));
    const tocca = (l) => opzioni.hasTouch ? l.tap() : l.click();
    await tocca(page.locator("#c-m1"));
    await tocca(page.getByText("Modifica", { exact: true }));
    await un_attimo(page, 100);
    assert.deepEqual(await page.evaluate(() => window.visto), [false, "c-m1"]);
    assert.equal(await fuoco(page), "dentro");
    await page.keyboard.press("Escape");
    await tocca(page.locator("#c-m1"));
    await tocca(page.getByText("Rinomina"));
    await un_attimo(page, 100);
    assert.equal(await fuoco(page), "altro", "un pulsante può portare il fuoco dove vuole");
    await page.locator("#c-m1").focus();
    await page.keyboard.press("Enter");
    await page.evaluate(() => { window.scatti = []; });
    await page.keyboard.down("Enter"); // apre la finestra: le ripetizioni non la inviano
    await un_attimo(page, 100);
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    assert.deepEqual(await page.evaluate(() => [document.getElementById("f").open, window.scatti]), [true, ["Modifica"]]);
    await contesto.close();
  }
});

test("il doppio clic non sceglie una voce, anche quando il menu finisce sotto il puntatore; nemmeno il doppio tocco", async () => {
  const html = `<div style="position:fixed;left:0;top:50%">${tre("m1")}</div>${menu("m1", Array.from({ length: 12 }, (_, i) => v("Voce " + i)).join(""))}`;
  for (const safari of [false, true]) {
    for (const opzioni of [misure(900, { viewport: { width: 900, height: 500 }, hasTouch: false, isMobile: false }), tel()]) {
      const { page, contesto } = await banco(opzioni, html);
      if (safari && opzioni.hasTouch) await senzaConteggio(page);
      const b = await page.locator("#c-m1").boundingBox();
      const x = b.x + 20, y = b.y + 20;
      if (opzioni.hasTouch) {
        await page.touchscreen.tap(x, y);
        await un_attimo(page, 120);
        await page.touchscreen.tap(x, y);
        await un_attimo(page, 120);
        await page.touchscreen.tap(x, y); // il terzo conta ancora da dove si è partiti
      } else await page.mouse.dblclick(x, y);
      await un_attimo(page, 100);
      assert.deepEqual(await scatti(page), [], `${safari}`);
      assert.ok(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest("#m1 .menu-v"), [x, y]), "il menu copre il comando");
      // passato il mezzo secondo la voce sotto il dito si sceglie
      await un_attimo(page, 460);
      if (opzioni.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await un_attimo(page, 100);
      assert.equal((await scatti(page)).length, 1, `${safari}`);
      await contesto.close();
    }
  }
});

test("conferma in una voce: un doppio tocco non la esegue, anche dove il browser non conta i tocchi", async () => {
  const { page, contesto } = await banco(tel());
  await senzaConteggio(page);
  await page.locator("#c-m1").tap();
  await un_attimo(page, 500);
  const p = await page.locator("#elimina .menu-v").boundingBox();
  const tocca = () => page.touchscreen.tap(p.x + p.width / 2, p.y + p.height / 2);
  await tocca();
  await un_attimo(page, 120);
  await tocca();
  await un_attimo(page);
  assert.deepEqual([(await stato(page)).aperto, await scatti(page)], [true, []]);
  await un_attimo(page, 500);
  await tocca();
  await un_attimo(page);
  assert.deepEqual(await scatti(page), ["Elimina", "inviato elimina"]);
  await contesto.close();
});

test("col mouse due clic vicini e svelti sono due clic: il conto lo fa il browser", async () => {
  for (const senzaTipo of [false, true]) { // true: Safari vecchio, il clic non dice con che cosa è stato fatto
    const { page, contesto } = await banco();
    if (senzaTipo) await page.evaluate(() => {
      const nativo = Object.getOwnPropertyDescriptor(PointerEvent.prototype, "pointerType").get;
      Object.defineProperty(PointerEvent.prototype, "pointerType", { configurable: true, get() { return this.type === "click" ? undefined : nativo.call(this); } });
    });
    const b = await page.locator("#c-m1").boundingBox(), x = b.x + 10, y = b.y + b.height - 8;
    await page.mouse.click(x, y);
    await page.mouse.move(x, y + 24, { steps: 3 });
    await un_attimo(page, 200);
    await page.mouse.click(x, y + 24);
    await un_attimo(page);
    assert.deepEqual(await scatti(page), ["Apri"], `${senzaTipo}`);
    await contesto.close();
  }
});

test("doppio tocco: il secondo non preme ciò che il primo ha fatto comparire o scoperto", async () => {
  const righe = Array.from({ length: 16 }, (_, i) => `<a class="trow" href="#r${i}"><span class="trow-tx"><span class="trow-t">Riga ${i}</span></span></a>`).join("");
  const due = (id) => `<div><button type="button" class="btn due" id="${id}1">Sì</button><button type="button" class="btn due" id="${id}2">No</button></div>`;
  const html = `<div class="card">${tre("m")}${due("p")}${righe}</div>
    ${menu("m", v("Duplica", 'id="dup"') + v("Elimina…", 'data-foglio="f" id="el"'))}
    <dialog class="foglio" id="f" role="alertdialog" aria-label="Eliminare?"><form id="fm"><div class="sh-body">Non si recupera. ${due("f")}</div><div class="sh-foot"><button type="button" class="btn" data-chiudi id="no">Annulla</button><button class="btn pericolo" id="si">Elimina</button></div></form></dialog>`;
  for (const safari of [false, true]) {
    const { page, contesto } = await banco(tel(), html);
    if (safari) await senzaConteggio(page);
    const punto = async (sel, fx = 0.5) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width * fx, b.y + b.height / 2]; };
    const tocca = async ([x, y], volte = 2) => { for (let i = 0; i < volte; i++) { await page.touchscreen.tap(x, y); await un_attimo(page, 150); } await un_attimo(page, 600); };
    const sotto = ([x, y]) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y).closest("a,button,dialog"); return e.id || e.textContent.trim(); }, [x, y]);
    const azzera = () => page.evaluate(() => { window.scatti = []; location.hash = ""; });
    const apriMenu = async () => { await page.locator("#c-m").tap(); await un_attimo(page, 600); };

    // il ⋯ in alto: il secondo tocco cade sul velo del foglio e non lo richiude
    await tocca(await punto("#c-m"));
    assert.equal((await stato(page, "m")).aperto, true, `${safari}: ⋯`);
    // una voce che chiude il menu: sotto c'è una riga
    let p = await punto("#dup");
    await tocca(p);
    assert.match(await sotto(p), /^Riga/, "la voce copriva una riga");
    assert.deepEqual(await scatti(page), ["Duplica"], `${safari}: voce`);
    // «Elimina…»: sotto il dito sale la conferma con «Elimina»
    await apriMenu();
    await azzera();
    p = await punto("#el", 0.75);
    await tocca(p);
    assert.equal(await sotto(p), "si", "nella finestra lì c'è «Elimina»");
    assert.deepEqual(await scatti(page), ["Elimina…"], `${safari}: conferma`);
    // passato il mezzo secondo vale
    await tocca(p, 1);
    assert.deepEqual(await scatti(page), ["Elimina…", "inviato fm"]);
    // due pulsanti vicini nella stessa finestra (e poi nella pagina): valgono tutti e due
    const vicini = async (id) => {
      await page.evaluate(() => { window.premuti = []; document.querySelectorAll(".due").forEach((b) => { b.onclick = () => premuti.push(b.id); }); });
      const a = await punto(`#${id}1`, 1), b = await punto(`#${id}2`, 0);
      a[0] -= 4; b[0] += 4;
      assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) < 30, `vicini: ${a} ${b}`);
      await tocca(a, 1);
      await page.touchscreen.tap(...a);
      await un_attimo(page, 100);
      await page.touchscreen.tap(...b);
      await un_attimo(page, 600);
      assert.deepEqual(await page.evaluate(() => premuti), [`${id}1`, `${id}1`, `${id}2`], `${safari}: ${id}`);
    };
    await vicini("f");
    // «Annulla» chiude la finestra: sotto c'è una riga
    await azzera();
    p = await punto("#no", 0.2);
    await tocca(p);
    assert.match(await sotto(p), /^Riga/);
    assert.deepEqual(await scatti(page), [], `${safari}: annulla`);
    await vicini("p");
    await contesto.close();
  }
});

// Safari 16.4 (iPhone 8 e X): niente popover, «:popover-open» è un selettore sbagliato, niente @starting-style né allow-discrete
const IOS16 = async (contesto) => {
  await contesto.addInitScript(() => {
    for (const n of ["showPopover", "hidePopover", "togglePopover", "popover"]) delete HTMLElement.prototype[n];
    for (const C of [HTMLButtonElement, HTMLInputElement]) delete C.prototype.popoverTargetElement;
    for (const C of [Element, Document]) for (const n of ["matches", "closest", "querySelector", "querySelectorAll"]) {
      const nativo = C.prototype[n];
      if (nativo) C.prototype[n] = function (s) {
        if (String(s).includes(":popover-open")) throw new DOMException(`'${s}' is not a valid selector.`, "SyntaxError");
        return nativo.call(this, s);
      };
    }
  });
  await contesto.route("**/pindot/pindot.css", async (r) => {
    const risposta = await r.fetch();
    await r.fulfill({ response: risposta, body: (await risposta.text()).replace(/:popover-open|@starting-style|allow-discrete/g, "$&-ignoto") });
  });
};

test("senza popover (iOS 16): menu e tendine si aprono a foglio con ogni ingresso, avviso e finestra funzionano", async () => {
  for (const opzioni of [tel(), misure(1440)]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), { ...opzioni, prima: IOS16 });
    const tocca = async (s) => { await page.locator(s)[opzioni.hasTouch ? "tap" : "click"](); await un_attimo(page, 100); };
    const tre = '.riga-menu[popovertarget="m-verbale"]';
    const foglio = (id = "m-verbale") => page.locator(`#${id}`).evaluate((m) => m.open && m.matches(":modal") && m.dataset.modo === "foglio" && m.getClientRects().length > 0 && m.getBoundingClientRect().bottom <= innerHeight + 1);
    const chiuso = (id = "m-verbale") => page.locator(`#${id}`).evaluate((m) => !m.open && !m.getClientRects().length);
    assert.equal(await page.evaluate(() => "showPopover" in document.body), false);
    await tocca(tre);
    assert.ok(await foglio(), "⋯ apre il foglio");
    await tocca('#m-verbale button.menu-v >> text=Rinomina');
    assert.ok(await chiuso(), "la voce sceglie e chiude");
    await tocca(tre);
    await page.keyboard.press("Escape");
    await un_attimo(page);
    assert.ok(await chiuso(), "Esc");
    await tocca(tre);
    await page.mouse.click(10, 10);
    await un_attimo(page);
    assert.ok(await chiuso(), "velo");
    assert.equal(await page.locator(tre).getAttribute("aria-expanded"), "false");
    // tasto destro (mouse) o pressione lunga di Android (dito) sulla riga
    await contextmenu(page, '.drow[data-menu="m-verbale"]');
    await un_attimo(page, 100);
    assert.ok(await foglio(), "contextmenu");
    await page.keyboard.press("Escape");
    // avviso: nella pagina, e sopra il foglio aperto
    await page.evaluate(() => { window.annullati = 0; avviso("Fatto", () => annullati++); });
    await un_attimo(page, 500);
    await tocca(".toast:not(.cam-fermo) button");
    assert.equal(await page.evaluate(() => annullati), 1);
    await tocca(tre);
    await page.evaluate(() => avviso("Ancora", () => annullati++));
    await un_attimo(page, 500);
    await tocca("#m-verbale > .toast button");
    assert.equal(await page.evaluate(() => annullati), 2);
    await page.keyboard.press("Escape");
    // finestra
    await page.evaluate(() => document.querySelector("main").insertAdjacentHTML("afterbegin", '<button type="button" class="btn" id="apri" data-foglio="f">Apri</button><dialog class="foglio" id="f" aria-label="Prova"><div class="sh-body">Testo</div><div class="sh-foot"><button type="button" class="btn" data-chiudi id="no">Chiudi</button></div></dialog>'));
    await tocca("#apri");
    assert.equal(await page.locator("#f").evaluate((d) => d.matches(":modal")), true);
    await tocca("#no");
    assert.ok(await chiuso("f"));
    // tendina
    await page.goto(amb.url("campionario/pezzi/filtri.html"));
    await page.evaluate(() => document.fonts.ready);
    await tocca('.tendina[popovertarget="t-anno"]');
    assert.ok(await foglio("t-anno"), "la tendina apre");
    await page.keyboard.press("Escape");
    await un_attimo(page);
    assert.ok(await chiuso("t-anno"));
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("dentro una finestra: il primo Esc chiude il menu, il secondo la finestra (mouse, dito)", async () => {
  for (const opzioni of [misure(1440), tel()]) {
    const { page, contesto } = await banco(opzioni);
    const tocca = (l) => opzioni.hasTouch ? l.tap() : l.click();
    await page.evaluate(() => { const b = document.createElement("button"); b.id = "apri-f"; b.textContent = "Apri"; b.onclick = () => document.getElementById("finestra").showModal(); document.querySelector("main").prepend(b); });
    await tocca(page.locator("#apri-f"));
    await tocca(page.locator("#c-m3"));
    await un_attimo(page, 100);
    assert.equal((await stato(page, "m3")).aperto, true);
    await tocca(page.locator("#m3 .menu-v")); // si tocca davvero: non è inerte
    await un_attimo(page);
    assert.equal((await stato(page, "m3")).aperto, false);
    await tocca(page.locator("#c-m3"));
    await page.keyboard.press("Escape");
    await un_attimo(page, 100);
    assert.deepEqual(await page.evaluate(() => [document.getElementById("finestra").open, document.getElementById("m3").matches(":popover-open, [open]")]), [true, false]);
    await page.keyboard.press("Escape");
    await un_attimo(page, 100);
    assert.equal(await page.evaluate(() => document.getElementById("finestra").open), false);
    await contesto.close();
  }
});

test("il foglio che esce tiene le voci in colonna", async () => {
  const { page, contesto } = await banco(tel());
  await page.locator("#c-m1").tap();
  await un_attimo(page, 500);
  const disposto = () => page.locator("#m1").evaluate((m) => { const [a, b] = m.querySelectorAll(".menu-v"); return { alto: m.offsetHeight, sotto: b.offsetTop > a.offsetTop }; });
  const prima = await disposto();
  const esce = await page.evaluate(() => { const m = document.getElementById("m1"); window.menu.chiudi(); const [a, b] = m.querySelectorAll(".menu-v"); return { visibile: getComputedStyle(m).display, alto: m.offsetHeight, sotto: b.offsetTop > a.offsetTop }; });
  assert.deepEqual(esce, { visibile: "flex", ...prima });
  assert.equal(prima.sotto, true);
  await contesto.close();
});

test("dentro una finestra il fuoco torna al ⋯ anche quando il browser lo rende alla finestra", async () => {
  const { page, contesto } = await banco();
  await page.evaluate(() => { const d = document.getElementById("finestra"); d.insertAdjacentHTML("beforeend", '<p id="riga-f" data-menu="m3">Riga</p>'); d.showModal(); });
  await page.locator("#riga-f").click({ button: "right" });
  await page.keyboard.press("Escape");
  await un_attimo(page);
  assert.equal(await fuoco(page), "c-m3");
  // vale per la finestra che lo rende al posto del browser, non per un contenitore che aveva il fuoco
  await page.evaluate(() => { document.getElementById("finestra").close(); const d = document.querySelector("main > .card"); d.id = "lista"; d.tabIndex = 0; d.focus(); });
  await page.locator("#testo").click({ button: "right" });
  await page.keyboard.press("Escape");
  await un_attimo(page);
  assert.equal(await fuoco(page), "lista");
  await contesto.close();
});

test("dentro una finestra, menu aperto con la pressione lunga: il primo Esc chiude solo il menu", async () => {
  const { page, contesto } = await banco(tel(), `<button type="button" id="apri-f">Apri</button>
    <dialog id="finestra" aria-label="Finestra" style="min-width:var(--larghezza-pannello)"><div class="drow" data-menu="m1" id="riga"><div class="drow-t">Riga</div></div>${menu("m1", v("Voce"))}</dialog>`);
  await page.evaluate(() => { document.getElementById("apri-f").onclick = () => document.getElementById("finestra").showModal(); });
  await page.locator("#apri-f").tap();
  const d = await dito(contesto, page, "#riga");
  await d.giu();
  await page.waitForTimeout(650);
  await d.su();
  await un_attimo(page, 500);
  assert.equal((await stato(page)).foglio, true);
  const aperti = () => page.evaluate(() => [document.getElementById("finestra").open, document.getElementById("m1").open]);
  await page.keyboard.press("Escape");
  await un_attimo(page, 100);
  assert.deepEqual(await aperti(), [true, false]);
  await page.keyboard.press("Escape");
  await un_attimo(page, 100);
  assert.deepEqual(await aperti(), [false, false]);
  await contesto.close();
});

test("l'app chiude la finestra col menu aperto dentro: si chiude anche il menu, e la pagina si tocca", async () => {
  for (const opzioni of [misure(1440), tel()]) {
    const { page, contesto } = await banco(opzioni);
    const tocca = (l) => opzioni.hasTouch ? l.tap() : l.click();
    await page.evaluate(() => { const b = document.createElement("button"); b.id = "apri-f"; b.textContent = "Apri"; const f = document.getElementById("finestra"); f.className = "foglio"; b.onclick = () => f.showModal(); document.querySelector("main").prepend(b); });
    await tocca(page.locator("#apri-f"));
    await un_attimo(page, 500);
    await tocca(page.locator("#c-m3"));
    await un_attimo(page, 100);
    await page.evaluate(() => document.getElementById("finestra").close());
    await un_attimo(page, 100);
    assert.deepEqual([(await stato(page, "m3")).aperto, await page.locator("#c-m3").getAttribute("aria-expanded"), await fuoco(page)], [false, "false", "apri-f"]);
    await contesto.close();
  }
});

test("con la barra di scorrimento classica il foglio non sposta la pagina", async (t) => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] }); // le prove di norma la nascondono
  t.after(() => browser.close());
  const { page, contesto } = await apri(browser, amb.url(PAGINA), { viewport: { width: 1000, height: 500 }, hasTouch: true });
  const largo = () => page.evaluate(() => document.body.getBoundingClientRect().width);
  const prima = await largo();
  assert.ok(prima < 1000, "la barra c'è");
  await page.locator('.riga-menu[popovertarget="m-verbale"]').tap();
  assert.equal(await largo(), prima);
  await page.keyboard.press("Escape");
  await un_attimo(page);
  assert.deepEqual([await largo(), await page.evaluate(() => document.documentElement.style.scrollbarGutter)], [prima, ""]);
});

test("foglio col telefono in orizzontale: con sette voci scorre, e l'ultima sta dentro", async () => {
  const { page, contesto } = await banco(tel({ viewport: { width: 667, height: 375 } }), tre("m1") + menu("m1", Array.from({ length: 7 }, (_, i) => v("Voce " + i)).join("")));
  await page.locator("#c-m1").tap();
  await un_attimo(page, 500);
  assert.ok(await page.locator("#m1").evaluate((m) => m.scrollHeight > m.clientHeight && getComputedStyle(m).overflowY === "auto"), "scorre");
  await page.locator("#m1").evaluate((m) => { m.scrollTop = m.scrollHeight; });
  const [u, m] = [await page.locator("#m1 .menu-v").last().boundingBox(), await page.locator("#m1").boundingBox()];
  assert.ok(m.y >= 0 && u.y >= m.y && u.y + u.height <= 375.5, JSON.stringify([m, u]));
  await contesto.close();
});

test("lo stesso menu dopo un riquadro si apre a foglio al suo posto, e da un bordo non si misura stretto", async () => {
  const lungo = v("Un testo abbastanza lungo per arrivare alla larghezza piena del menu");
  const { page, contesto } = await banco(misure(900, { viewport: { width: 900, height: 500 }, hasTouch: true, isMobile: false }),
    `<div id="qui" style="position:fixed;right:0;top:0">${tre("m1")}${menu("m1", lungo)}</div>`);
  for (let i = 0; i < 2; i++) {
    await page.locator("#c-m1").click();
    assert.equal((await rett(page, "#m1")).w, 320, `apertura ${i + 1}`);
    await page.keyboard.press("Escape");
  }
  await page.locator("#c-m1").click(); // la finestra si stringe col menu aperto: si misura da capo, non dal posto di prima
  await page.setViewportSize({ width: 600, height: 500 });
  await un_attimo(page, 100);
  const r = await rett(page, "#m1");
  assert.ok(r.w === 320 && r.r <= 592, JSON.stringify(r));
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 900, height: 500 });
  await page.locator("#c-m1").tap();
  await un_attimo(page, 500);
  const m = await rett(page, "#m1");
  assert.deepEqual([(await stato(page)).foglio, Math.round(m.rb), Math.round(m.rl)], [true, 500, 170]);
  await contesto.close();
});

test("conferma armata: chiuso il menu, alla riapertura il pulsante è com'era; Esc prima disarma", async () => {
  for (const opzioni of [misure(1440), tel()]) {
    const { page, contesto } = await banco(opzioni);
    const tocca = (l) => opzioni.hasTouch ? l.tap() : l.click();
    const voce = page.locator("#elimina .menu-v");
    await tocca(page.locator("#c-m1"));
    await tocca(voce);
    await page.keyboard.press("Escape");
    await un_attimo(page, 100);
    assert.deepEqual([(await stato(page)).aperto, (await voce.textContent()).trim()], [true, "Elimina"]);
    await tocca(voce);
    if (opzioni.hasTouch) await page.touchscreen.tap(100, 40); else await page.locator("#fuori").click();
    await un_attimo(page, 500);
    assert.deepEqual([(await stato(page)).aperto, (await voce.textContent()).trim()], [false, "Elimina"]);
    await contesto.close();
  }
});

test("window.menu: lista o dialog, a un elemento o a un punto; testo come testo; il menu creato se ne va", async () => {
  const { page, contesto } = await banco();
  await page.evaluate(() => {
    const b = document.createElement("button"); b.id = "s"; b.textContent = "Apri"; b.dataset.menuTitolo = "Azioni sulla pagina";
    b.onclick = () => window.menu.apri(b, [{ testo: "<b>grassetto</b>", azione: () => window.scatti.push("fatto") }, { testo: "Vai", href: "#vai", pericolo: true }]);
    document.querySelector("main").prepend(b);
  });
  await page.locator("#s").click();
  const creato = page.locator("dialog[data-creato]");
  assert.equal(await creato.getAttribute("aria-label"), "Azioni sulla pagina");
  assert.equal(await creato.locator("b").count(), 0);
  assert.equal(await creato.locator(".menu-v").first().textContent(), "<b>grassetto</b>");
  assert.equal(await creato.locator("a.menu-v.pericolo").getAttribute("href"), "#vai");
  await creato.locator(".menu-v").first().click();
  await un_attimo(page, 100);
  assert.deepEqual(await scatti(page), ["fatto"]);
  assert.equal(await creato.count(), 0);
  assert.equal(await fuoco(page), "s");
  for (const aperti of [1, 0, 1]) { // il secondo clic sullo stesso pulsante chiude, il terzo riapre
    await page.locator("#s").click();
    await un_attimo(page, 100);
    assert.equal(await creato.count(), aperti);
  }
  await page.evaluate(() => window.menu.chiudi());
  await page.evaluate(() => window.menu.apri({ x: 300, y: 200 }, [{ testo: "Uno" }]));
  const m = await rett(page, "dialog[data-creato]");
  assert.deepEqual([m.l, m.t], [300, 200]);
  assert.equal(await creato.getAttribute("aria-label"), "Azioni");
  await page.evaluate(() => window.menu.chiudi());
  await un_attimo(page);
  assert.equal(await creato.count(), 0);
  await page.evaluate(() => window.menu.apri(document.getElementById("fuori"), document.getElementById("m2")));
  assert.equal((await stato(page, "m2")).aperto, true);
  await page.evaluate(() => window.menu.chiudi());
  assert.equal(await page.locator("#m2").count(), 1, "un dialog della pagina resta");
  await page.evaluate(() => window.menu.apri(document.getElementById("fuori"), []));
  assert.equal(await creato.count(), 0, "una lista vuota non apre niente");
  await page.evaluate(() => { document.getElementById("finestra").showModal(); window.menu.apri(document.getElementById("c-m3"), [{ testo: "Dentro", azione: () => window.scatti.push("dentro") }]); });
  await page.locator("dialog[data-creato] .menu-v").click(); // fuori dalla finestra sarebbe inerte
  assert.ok((await scatti(page)).includes("dentro"));
  await contesto.close();
});

test("menu nati dopo: si aprono con i ruoli, e il dito li apre a foglio; con una tastiera sul tablet, a riquadro", async () => {
  const { page, contesto } = await banco(tel(), "");
  await page.evaluate((html) => { document.querySelector("main").insertAdjacentHTML("beforeend", html); }, `<div class="drow" data-menu="dopo" tabindex="0" id="d"><div class="drow-t">Nata dopo</div>${tre("dopo")}</div>${menu("dopo", v("Ciao"))}`);
  await page.locator("#c-dopo").tap();
  assert.equal((await stato(page, "dopo")).foglio, true);
  // chiuso il foglio, «close» arriva al disegno dopo: un comando premuto prima riapre lo stesso
  await page.evaluate(() => { document.getElementById("dopo").close(); document.getElementById("c-dopo").click(); });
  assert.equal((await stato(page, "dopo")).foglio, true);
  await page.keyboard.press("Escape");
  await page.locator("#c-dopo").focus();
  await page.keyboard.press("Enter");
  const s = await stato(page, "dopo");
  assert.deepEqual([s.foglio, s.ruolo, s.voci], [false, "menu", ["menuitem"]]);
  await page.locator("#dopo").evaluate((m) => m.replaceWith(m.cloneNode(true))); // l'app riscrive il pezzo a menu aperto
  await page.locator("#c-dopo").tap();
  await un_attimo(page, 100);
  assert.deepEqual([(await stato(page, "dopo")).aperto, await page.locator("#c-dopo").getAttribute("aria-expanded")], [true, "true"]);
  await contesto.close();
});

const PEGGIO = `<div class="drow" data-menu="m1">${tre("m1")}</div>${menu("m1", `<p class="menu-t" aria-hidden="true">${"Titololunghissimo".repeat(6)}</p>
  ${v("Parolasenzaspazi".repeat(5))}<a class="menu-v" href="#x" aria-current="true">Scelta con un testo lungo lungo lungo lungo lungo lungo lungo</a>${v("999.999.999.999,99 €")}
  <div class="menu-g" role="group" aria-label="Gruppo"><p class="menu-gt" aria-hidden="true">${"Gruppolunghissimo".repeat(4)}</p>${v("Elimina", "").replace("menu-v", "menu-v pericolo")}</div>`)}`;
for (const [dove, opzioni] of [["360", misure(360)], ["390", misure(390)], ["900", misure(900)], ["1440", misure(1440)], ["zoom 200%", misure(720, { viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 })]]) {
  for (const hash of ["", "#grande"]) {
    test(`aperto coi dati peggiori a ${dove}${hash}: contrasti, bersagli, niente di lato`, async () => {
      const { page, contesto, errori } = await banco(opzioni, PEGGIO, hash);
      if (opzioni.hasTouch) await page.locator("#c-m1").tap(); else await page.locator("#c-m1").click();
      await un_attimo(page, 500);
      const r = await page.evaluate(esamina, opzioni.hasTouch);
      assert.deepEqual([r.contrasti, r.piccoli, errori], [[], [], []]);
      assert.equal(r.largo, opzioni.viewport.width);
      assert.ok(await page.locator("#m1").evaluate((m) => m.scrollWidth <= m.clientWidth), "il menu non scorre di lato");
      const m = await rett(page, "#m1");
      assert.ok(m.rl >= 0 && m.rt >= 0 && m.rr <= opzioni.viewport.width && m.rb <= opzioni.viewport.height + 0.5, JSON.stringify(m));
      await contesto.close();
    });
  }
}

test("colori forzati: contorno al menu, al ⋯ e alla voce scelta; trasparenza ridotta: fondo pieno", async () => {
  let r = await banco(misure(1440, { forcedColors: "active" }), PEGGIO);
  await r.page.locator("#c-m1").click();
  assert.deepEqual(await r.page.evaluate(() => ["#m1", "#c-m1", "#m1 a.menu-v"].map((s) => getComputedStyle(document.querySelector(s)).borderTopWidth)), ["1px", "1px", "2px"]);
  await r.contesto.close();
  r = await banco(misure(1440), PEGGIO);
  const cdp = await r.contesto.newCDPSession(r.page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await r.page.locator("#c-m1").click();
  assert.deepEqual(await r.page.locator("#m1").evaluate((m) => [getComputedStyle(m).backgroundColor, getComputedStyle(m).backdropFilter]), ["rgb(255, 255, 255)", "none"]);
  await r.contesto.close();
});

test("dalla barra il riquadro si stacca dal gruppo, o dalla barra fissa, ed è allineato al comando", async () => {
  const cmd = (id) => `<button type="button" class="btn" id="c-${id}" popovertarget="${id}" aria-haspopup="menu">Menu</button>`;
  const barra = (cls) => `<header class="bar ${cls}"><div class="bar-nav"><div class="bar-l"><h1 class="bar-title">Soci</h1></div></div><div class="acts">${cmd("m1")}</div><div class="bar-stato">${cmd("m2")}</div></header>
    ${menu("m1", v("Uno") + v("Due"))}${menu("m2", v("Uno") + v("Due"))}`;
  // [stacco verticale dal gruppo, scarto orizzontale dal comando]
  const posto = (page, id, gruppo) => page.evaluate(([id, gruppo]) => {
    const r = (s) => document.querySelector(s).getBoundingClientRect(), m = r(`#${id}`), c = r(`#c-${id}`), g = r(gruppo);
    return [m.top >= g.bottom ? m.top - g.bottom : -(g.top - m.bottom), Math.min(Math.abs(m.left - c.left), Math.abs(m.right - c.right))];
  }, [id, gruppo]);
  for (const [larghezza, cls, gruppi, attesi] of [
    [1200, "", [".acts", ".bar-stato"], 4],
    [1200, "fissa", [".bar", ".bar"], 4],
    [600, "", [".acts", ".bar-stato"], null], // col mouse in una finestra stretta i comandi stanno in basso: il menu va sopra
    [600, "fissa", [".acts", ".bar-stato"], null],
  ]) {
    const { page, contesto } = await banco({ viewport: { width: larghezza, height: 844 } }, barra(cls));
    for (const [i, id] of ["m1", "m2"].entries()) {
      await page.locator(`#c-${id}`).click();
      await un_attimo(page, 300);
      const [stacco, scarto] = await posto(page, id, gruppi[i]);
      assert.equal(stacco, attesi ?? (i ? 4 : -4), `${larghezza} ${cls} ${id}`);
      assert.ok(scarto <= 0.5, `${larghezza} ${cls} ${id}: non allineato al comando (${scarto})`);
      await page.keyboard.press("Escape");
    }
    await contesto.close();
  }
});

test("da tastiera il fuoco parte dalla prima voce che si può usare; le spente restano raggiungibili", async () => {
  const spenta = (t) => v(t, 'aria-disabled="true"');
  const { page, contesto } = await banco(misure(1440), tre("m1") + tre("m2")
    + menu("m1", spenta("Prima") + v("Seconda") + v("Terza")) + menu("m2", spenta("Uno") + spenta("Due")));
  await page.locator("#c-m1").focus();
  await page.keyboard.press("Enter");
  assert.equal(await fuoco(page), "Seconda");
  await page.keyboard.press("ArrowUp");
  assert.equal(await fuoco(page), "Prima");
  await page.keyboard.press("Escape");
  await page.locator("#c-m2").focus();
  await page.keyboard.press("Enter");
  assert.equal(await fuoco(page), "Uno");
  await contesto.close();
});

// ----- il foglio si chiude trascinandolo in giù -----
const SEI = tre("m1") + menu("m1", `<p class="menu-t" aria-hidden="true">Verbale</p>${v("Apri")}${v("Rinomina")}${v("Sposta")}${v("Stampa")}
  <form action="#invio" id="elimina"><button class="menu-v pericolo" data-conferma="Sì, elimina">Elimina</button></form>`);
const attributo = (page, id = "m1") => page.locator(`#${id}`).evaluate((m) => m.hasAttribute("data-tira"));
const cima = (page, id = "m1") => page.locator(`#${id}`).evaluate((m) => m.getBoundingClientRect().top);
async function foglio(opzioni = tel(), html = SEI) {
  const r = await banco(opzioni, html);
  await r.page.locator("#c-m1").tap();
  await un_attimo(r.page, 550);
  return r;
}
const chiusoDaGesto = async (page, contesto, errori) => {
  await un_attimo(page, 600);
  assert.deepEqual([(await stato(page)).aperto, await page.locator("#c-m1").getAttribute("aria-expanded"), await fuoco(page), await scatti(page), errori], [false, "false", "c-m1", [], []]);
  assert.equal(await page.locator("#m1").getAttribute("style") || "", "");
  await contesto.close();
};

// [nome, passi, resta aperto, come]
for (const [nome, passi, resta, come] of [
  ["lungo chiude", [40, 120, 240, 320], false, { sosta: 200 }],
  ["strappo chiude", [30, 100], false, { orari: true }],
  ["corto torna su", [20, 40, 60], true, { ms: 60, sosta: 200 }],
]) {
  test(`menu trascinato da una voce: ${nome}, e la voce non scatta`, async () => {
    const { page, contesto, errori } = await foglio();
    const riposo = await cima(page);
    const d = await dito(contesto, page, "#m1 .menu-v >> nth=1");
    await d.trascina(passi, come);
    if (!resta) return chiusoDaGesto(page, contesto, errori);
    await un_attimo(page, 600);
    assert.deepEqual([(await stato(page)).aperto, await cima(page), await scatti(page), errori], [true, riposo, [], []]);
    await page.locator("#m1 .menu-v").nth(1).tap(); // il tocco resta la scelta
    await un_attimo(page, 500);
    assert.deepEqual([await scatti(page), (await stato(page)).aperto], [["Rinomina"], false]);
    await contesto.close();
  });
}

test("menu: dopo un trascinamento corto il clic non sceglie la voce, né conferma; dal velo non si trascina", async () => {
  const { page, contesto } = await foglio();
  const elimina = page.locator("#elimina .menu-v");
  await elimina.tap(); // armata
  await un_attimo(page, 600);
  const d = await dito(contesto, page, "#elimina .menu-v");
  // fino a circa 15 px il browser manda il clic anche se intanto il foglio è stato trascinato
  await d.trascina([14, 12], { sosta: 200 });
  await un_attimo(page, 500);
  assert.deepEqual([(await stato(page)).aperto, (await elimina.textContent()).trim(), await page.evaluate(() => window.scatti.filter((x) => x.startsWith("inviato")))], [true, "Sì, elimina", []]);
  const riposo = await cima(page);
  const cdp = await contesto.newCDPSession(page);
  const tocco = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 100, y }] });
  await tocco("touchStart", 40);
  await tocco("touchMove", 200);
  await tocco("touchMove", 700);
  assert.equal(await cima(page), riposo);
  await tocco("touchEnd");
  await contesto.close();
});

test("menu: l'app trattiene la chiusura e il foglio torna su", async () => {
  const { page, contesto } = await foglio();
  await page.evaluate(() => m1.addEventListener("cancel", (e) => e.preventDefault()));
  const riposo = await cima(page);
  await (await dito(contesto, page, "#m1 .menu-t")).trascina([40, 320], { sosta: 200 });
  await un_attimo(page, 600);
  assert.deepEqual([(await stato(page)).aperto, await cima(page), await page.locator("#c-m1").getAttribute("aria-expanded")], [true, riposo, "true"]);
  await contesto.close();
});

test("menu: la maniglia c'è solo sul foglio col gesto; afferrato mentre entra non salta", async () => {
  const maniglia = (page) => page.locator("#m1").evaluate((m) => getComputedStyle(m, "::before").content !== "none");
  for (const [opzioni, attesa] of [[tel(), true], [misure(600), true], [misure(1440), false], [tel({ javaScriptEnabled: false }), false]]) {
    const { page, contesto } = await banco(opzioni, SEI);
    if (opzioni.hasTouch) await page.locator("#c-m1").tap(); else await page.locator("#c-m1").click();
    await un_attimo(page, 500);
    assert.equal(await maniglia(page), attesa, JSON.stringify(opzioni));
    await contesto.close();
  }
  const { page, contesto } = await banco(tel(), SEI);
  await page.locator("#c-m1").tap();
  await page.evaluate(() => m1.getAnimations().forEach((a) => { a.pause(); a.currentTime = 60; }));
  const prima = await cima(page);
  const d = await dito(contesto, page, "#m1 .menu-t");
  await d.giu();
  await d.muovi(11); // appena oltre la soglia
  assert.ok(Math.abs(await cima(page) - prima) < 2, "preso dov'era");
  await d.muovi(50);
  assert.ok(Math.abs(await cima(page) - prima - 40) < 1);
  await contesto.close();
});

test("un menu che scorre non ha maniglia e scorre col dito", async () => {
  const lungo = tre("m1") + menu("m1", Array.from({ length: 20 }, (_, i) => v("Voce " + i)).join(""));
  const { page, contesto } = await foglio(tel(), lungo);
  assert.equal(await attributo(page), false);
  await (await dito(contesto, page, "#m1 .menu-v >> nth=6")).trascina([-40, -120, -220]);
  await un_attimo(page, 500);
  assert.ok(await page.locator("#m1").evaluate((m) => m.scrollTop > 0), "scorre");
  await page.locator("#m1").evaluate((m) => { m.scrollTop = 0; });
  await (await dito(contesto, page, "#m1 .menu-v >> nth=1")).trascina([40, 300]);
  await un_attimo(page, 500);
  assert.equal((await stato(page)).aperto, true);
  await contesto.close();
});

test("un avviso che fa scorrere il menu toglie il gesto, e l'ultima voce si raggiunge; dall'avviso non si trascina", async () => {
  const voci = (n) => tre("m1") + menu("m1", Array.from({ length: n }, (_, i) => v("Voce " + i)).join(""));
  // tredici voci stanno nello schermo; con l'avviso, che sopra non ci sta, no
  let r = await foglio(tel(), voci(13));
  assert.equal(await attributo(r.page), true, "senza avviso il gesto c'è");
  await r.page.evaluate(() => avviso("Spostato. ".repeat(12), () => {}));
  await un_attimo(r.page, 500);
  assert.equal(await attributo(r.page), false);
  await (await dito(r.contesto, r.page, "#m1 .menu-v >> nth=6")).trascina([-40, -150, -300, -450]);
  await un_attimo(r.page, 500);
  const [u, a] = [await r.page.locator("#m1 .menu-v").last().boundingBox(), await r.page.locator("#m1 > .toast").boundingBox()];
  assert.ok(u.y + u.height <= a.y + 1, `l'ultima voce sta sopra l'avviso ${JSON.stringify([u, a])}`);
  // ↶, o l'app che lo toglie: il menu non scorre più e il gesto torna
  await r.page.locator("#m1 > .toast button").tap();
  await un_attimo(r.page, 100);
  assert.equal(await attributo(r.page), true, "tolto con ↶");
  await r.page.evaluate(() => { window.tt = avviso("Spostato. ".repeat(12), () => {}); });
  await un_attimo(r.page, 500);
  assert.equal(await attributo(r.page), false);
  await r.page.evaluate(() => tt.remove());
  await un_attimo(r.page, 100);
  assert.equal(await attributo(r.page), true, "tolto dall'app");
  await r.contesto.close();
  // il testo lungo di un avviso sopra un menu che si trascina scorre col dito
  r = await foglio(tel(), voci(2));
  await r.page.evaluate(() => avviso("parola ".repeat(400), () => {}));
  await un_attimo(r.page, 600);
  assert.equal(await attributo(r.page), true);
  await (await dito(r.contesto, r.page, "#m1 > .toast > span")).trascina([-20, -60, -100]);
  await r.page.waitForFunction(() => document.querySelector("#m1 > .toast > span").scrollTop > 0, null, { timeout: 2000 });
  await r.contesto.close();
  // l'avviso che sta sopra il foglio: il gesto resta al foglio, non all'avviso
  r = await foglio();
  await r.page.evaluate(() => avviso("Spostato", () => {}));
  await un_attimo(r.page, 500);
  const riposo = await cima(r.page);
  await (await dito(r.contesto, r.page, "#m1 > .toast > span")).trascina([40, 320], { sosta: 200 });
  await un_attimo(r.page, 500);
  assert.deepEqual([(await stato(r.page)).aperto, await cima(r.page), await attributo(r.page)], [true, riposo, true]);
  await r.contesto.close();
});

test("menu creato da window.menu: trascinato in giù se ne va (anche dove «overlay» non c'è)", async () => {
  for (const safari of [false, true]) {
    const { page, contesto, errori } = await banco(tel(), '<button type="button" class="btn" id="s">Apri</button>');
    if (safari) await page.evaluate(() => { const s = CSS.supports.bind(CSS); CSS.supports = (p, v) => p === "overlay" ? false : s(p, v); });
    await page.evaluate(() => { s.onclick = () => window.menu.apri(s, [{ testo: "Uno", azione: () => window.scatti.push("uno") }, { testo: "Due" }]); });
    await page.locator("#s").tap();
    await un_attimo(page, 550);
    await (await dito(contesto, page, "dialog[data-creato] .menu-v >> nth=0")).trascina([40, 300], { sosta: 200 });
    await page.locator("dialog[data-creato]").waitFor({ state: "detached" });
    assert.deepEqual([await fuoco(page), await scatti(page), errori], ["s", [], []]);
    await contesto.close();
  }
});

test("menu: un tocco che trema sceglie la voce, e così il tocco dopo un dito veloce in su", async () => {
  for (const prima of ["trema", "in su"]) {
    const { page, contesto } = await foglio();
    const b = await page.locator("#m1 .menu-v").nth(1).boundingBox();
    const d = await dito(contesto, page, "#m1 .menu-v >> nth=1");
    if (prima === "trema") {
      await d.giu();
      await d.muovi(3);
      await d.su();
    } else {
      await d.trascina([-30, -70, -110, -150], { ms: 0 });
      await un_attimo(page, 200);
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    }
    await un_attimo(page, 400);
    assert.deepEqual(await scatti(page), ["Rinomina"], prima);
    await contesto.close();
  }
});

// in Safari un «touchmove» annullato toglie il clic: Chromium non lo mostra, quindi si guarda l'evento
test("menu e finestra: il movimento del dito si annulla solo oltre la soglia, e mai in un menu dentro il titolo", async () => {
  const { page, contesto } = await foglio();
  const annullati = (sel, da) => page.evaluate(([sel, da]) => {
    const el = document.querySelector(da || sel), r = document.querySelector(sel).getBoundingClientRect(), x = r.left + 30, y = r.top + 20;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: y }));
    const esito = [2, 9, 14, -14].map((giu) => {
      const tocco = new Touch({ identifier: 7, target: el, clientX: x, clientY: y + giu });
      return !el.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, cancelable: true, touches: [tocco] }));
    });
    el.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, isPrimary: true, pointerId: 7, pointerType: "touch" }));
    return esito;
  }, [sel, da]);
  assert.deepEqual(await annullati("#m1 .menu-v"), [false, false, true, true]);
  await page.evaluate(() => {
    m1.close();
    document.body.insertAdjacentHTML("beforeend", '<dialog class="foglio" id="f9"><h2 class="sh-t">Titolo</h2><div class="sh-body">Testo</div></dialog>');
    f9.showModal();
    const dentro = document.createElement("dialog"); // il menu di un ⋯ scritto nel titolo
    dentro.id = "f9m";
    f9.querySelector(".sh-t").append(dentro);
  });
  await un_attimo(page, 500);
  assert.deepEqual(await annullati("#f9 .sh-t"), [false, false, true, true]);
  assert.deepEqual(await annullati("#f9 .sh-t", "#f9m"), [false, false, false, false]);
  await contesto.close();
});

test("menu che scende per chiudersi (dove «overlay» non c'è): le voci non si premono più", async () => {
  const { page, contesto } = await foglio();
  await page.evaluate(() => { const s = CSS.supports.bind(CSS); CSS.supports = (p, v) => p === "overlay" ? false : s(p, v); });
  await (await dito(contesto, page, "#m1 .menu-t")).trascina([30, 120], { orari: true });
  // la discesa ferma a metà strada
  assert.equal(await page.evaluate(() => m1.getAnimations().filter((a) => !a.transitionProperty).map((a) => { a.pause(); a.currentTime = 40; }).length), 1);
  const b = await page.locator("#m1 .menu-v").first().boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await un_attimo(page, 100);
  assert.deepEqual([await scatti(page), (await stato(page)).aperto], [[], true]);
  await page.evaluate(() => m1.getAnimations().forEach((a) => a.play()));
  await un_attimo(page, 500);
  assert.equal((await stato(page)).aperto, false);
  await contesto.close();
});

test("menu ingrandito con le dita: niente gesto, e il dito in giù non lo chiude", async () => {
  const { page, contesto } = await foglio();
  assert.equal(await page.locator("#m1").evaluate((m) => getComputedStyle(m).touchAction), "pinch-zoom");
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await page.waitForFunction(() => !m1.hasAttribute("data-tira"), null, { timeout: 2000 });
  const tocco = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 100, y }] });
  await tocco("touchStart", 500);
  for (const y of [550, 650, 750]) await tocco("touchMove", y);
  await tocco("touchEnd");
  await un_attimo(page, 400);
  assert.equal((await stato(page)).aperto, true);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await page.waitForFunction(() => m1.hasAttribute("data-tira"), null, { timeout: 2000 });
  await contesto.close();
});
