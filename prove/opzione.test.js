// Opzione e interruttore: aspetto, pressione, spenti, errore del gruppo, reset, salvataggio da solo, colori forzati.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, esamina } = require("./aiuto");

const PAGINA = "campionario/pezzi/opzione.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const opt = (id, tipo, nome, titolo, sotto, altro = "") => `<label class="opt" id="o-${id}"><input type="${tipo}" name="${nome}" id="${id}" ${altro}><span><strong>${titolo}</strong><span>${sotto}</span></span></label>`;
const riga = (id, nome, altro = "") => `<label class="drow" id="r-${id}"><span class="drow-t">${nome}</span><input type="checkbox" role="switch" class="sw" id="${id}" ${altro}></label>`;
const BANCO = `
  <form id="f" class="modulo">
    <fieldset class="fld"><legend class="fld-l">Quota</legend>
      ${opt("a", "radio", "q", "Ordinaria", "Tutto l’anno", "checked")}${opt("b", "radio", "q", "Ridotta", "Sotto i 26 anni")}${opt("c", "radio", "q", "Sostenitrice", "Si attiva da gennaio", "disabled")}
    </fieldset>
    <fieldset class="fld"><legend class="fld-l">Posta</legend>${opt("d", "checkbox", "p", "Carta", "Manca l’indirizzo", "checked disabled")}</fieldset>
    <div class="card">${riga("s", "Testo grande")}${riga("t", "Avvisi", "checked")}${riga("u", "Spento", "disabled")}</div>
    <p><button type="reset" class="btn">Azzera</button></p>
  </form>`;
const SALVA = `<div class="card">${riga("s", "Elenco pubblico", "data-salva")}${riga("t", "Promemoria", "data-salva checked")}</div>`;

async function banco(opzioni = misure(1440), html = BANCO, hash = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + hash), opzioni);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.salva = []; window.cambi = [];
    document.addEventListener("salva", (e) => window.salva.push(e.detail));
    document.addEventListener("change", (e) => window.cambi.push([e.target.id, e.target.checked]));
  }, html);
  return r;
}
const stile = (page, sel, nomi, pseudo) => page.locator(sel).evaluate((e, [nomi, pseudo]) => { const s = getComputedStyle(e, pseudo); return nomi.map((n) => s[n]); }, [nomi, pseudo ?? null]);
const acceso = (page, sel) => page.locator(sel).isChecked();
const dopo = (page, ms = 400) => page.waitForTimeout(ms);
const bianco = "rgb(255, 255, 255)", velo = "rgb(239, 237, 231)", inchiostro = "rgb(28, 27, 25)";
const contorno = `${inchiostro} 0px 0px 0px 2px inset`;

test("opzione: su velo con l'angolo grande; scelta bianca col contorno di 2 px; controllo di 20 px color inchiostro", async () => {
  const { page, contesto } = await banco();
  assert.deepEqual(await stile(page, "#o-b", ["display", "backgroundColor", "borderTopLeftRadius", "boxShadow"]), ["flex", velo, "18px", "none"]);
  assert.deepEqual(await stile(page, "#o-a", ["backgroundColor", "boxShadow"]), [bianco, contorno]);
  assert.deepEqual(await stile(page, "#a", ["width", "height", "accentColor"]), ["20px", "20px", inchiostro]);
  assert.deepEqual(await stile(page, "#o-a strong", ["display", "fontWeight"]), ["block", "500"]);
  assert.deepEqual(await stile(page, "#o-a span span", ["display", "fontSize", "color"]), ["block", "16px", "rgb(69, 68, 63)"]);
  // il controllo sta al centro della prima riga del titolo
  const [c, t] = [await page.locator("#a").boundingBox(), await page.locator("#o-a strong").boundingBox()];
  assert.ok(Math.abs(c.y + c.height / 2 - (t.y + 14)) <= 1, `${c.y} ${t.y}`);
  await contesto.close();
});

test("opzione: si tocca tutta, anche sulla spiegazione; la scelta si sposta", async () => {
  const { page, contesto } = await banco(misure(390));
  await page.locator("#o-b span span").tap();
  assert.deepEqual([await acceso(page, "#a"), await acceso(page, "#b")], [false, true]);
  await dopo(page);
  assert.deepEqual(await stile(page, "#o-b", ["boxShadow"]), [contorno]);
  assert.deepEqual(await stile(page, "#o-a", ["boxShadow"]), ["none"]);
  await contesto.close();
});

test("opzione spenta: non si sceglie, il titolo si attenua, il motivo resta almeno a 4,5:1", async () => {
  const { page, contesto } = await banco();
  await page.locator("#o-c").click({ force: true });
  assert.equal(await acceso(page, "#c"), false);
  for (const id of ["c", "d"]) {
    const r = await page.locator(`#o-${id}`).evaluate((o) => {
      const opacita = (e) => { let a = 1; for (; e; e = e.parentElement) a *= Number(getComputedStyle(e).opacity); return a; };
      const num = (s) => s.match(/[\d.]+/g).map(Number);
      const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((t, k, i) => { const v = c[i] / 255; return t + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
      const fondo = num(getComputedStyle(o).backgroundColor), motivo = o.querySelector("span span"), a = opacita(motivo);
      const colore = num(getComputedStyle(motivo).color).map((v, i) => v * a + fondo[i] * (1 - a));
      return { rapporto: (luce(fondo) + 0.05) / (luce(colore) + 0.05), titolo: opacita(o.querySelector("strong")), cursore: getComputedStyle(o).cursor };
    });
    assert.ok(r.rapporto >= 4.5, `${id}: ${r.rapporto}`);
    assert.deepEqual([r.titolo, r.cursore], [0.55, "default"], id);
  }
  // spenta e scelta: si vede quale, ma non col contorno scuro di una scelta viva
  assert.deepEqual(await stile(page, "#o-d", ["backgroundColor", "boxShadow"]), [velo, "rgb(69, 68, 63) 0px 0px 0px 2px inset"]);
  await contesto.close();
});

test("errore del gruppo con data-errori: elenco, riga sotto il gruppo, e via quando si sceglie", async () => {
  const { page, contesto } = await banco(misure(390), `<form method="dialog" data-errori id="f"><fieldset class="fld" data-vuoto="Scegli come pagare."><legend class="fld-l">Pagamento</legend>${opt("a", "radio", "g", "Contanti", "In sede", "required")}${opt("b", "radio", "g", "Bonifico", "In banca", "required")}</fieldset><button class="btn">Continua</button></form>`);
  await page.getByRole("button", { name: "Continua" }).tap();
  await page.locator(".err.blocco a").waitFor();
  assert.equal(await page.locator("fieldset > .err").textContent(), "Errore: Scegli come pagare.");
  assert.deepEqual(await page.locator("#f input").evaluateAll((l) => l.map((i) => i.getAttribute("aria-invalid"))), ["true", "true"]);
  await page.locator(".err.blocco a").tap();
  assert.equal(await page.evaluate(() => document.activeElement.id), "a");
  await page.locator("#o-b").tap();
  await page.waitForFunction(() => !document.querySelector(".err"));
  assert.equal(await page.locator("[aria-invalid]").count(), 0);
  // in una pagina lunga, dall'elenco si arriva al gruppo e la domanda si vede
  await page.evaluate(() => {
    f.reset();
    f.querySelector("fieldset").insertAdjacentHTML("beforebegin", '<div style="height:1500px"></div>');
    f.insertAdjacentHTML("beforeend", '<div style="height:1500px"></div>');
    scrollTo(0, 0);
  });
  await page.getByRole("button", { name: "Continua" }).evaluate((b) => b.click());
  await page.locator(".err.blocco a").tap();
  assert.ok(await page.locator("legend").evaluate((l) => l.getBoundingClientRect().top >= 0), "la legenda è fuori in alto");
  await contesto.close();
});

test("interruttore: 52×32 in una riga che è tutta il bersaglio; spento almeno 3:1 sul bianco, acceso inchiostro col tondo a destra", async () => {
  const { page, contesto } = await banco(misure(390));
  assert.deepEqual(await stile(page, "#s", ["width", "height", "appearance"]), ["52px", "32px", "none"]);
  const [r, s] = [await page.locator("#r-s").boundingBox(), await page.locator("#s").boundingBox()];
  assert.ok(r.height >= 56);
  assert.ok(Math.abs(r.x + r.width - 16 - (s.x + s.width)) <= 1, "a destra");
  assert.ok(Math.abs(r.y + r.height / 2 - (s.y + s.height / 2)) <= 1, "al centro");
  const rapporto = await page.locator("#s").evaluate((e) => {
    const t = document.createElement("canvas").getContext("2d");
    t.fillStyle = getComputedStyle(e).backgroundColor;
    t.fillRect(0, 0, 1, 1);
    const l = [...t.getImageData(0, 0, 1, 1).data].slice(0, 3).reduce((tot, v, i) => tot + [0.2126, 0.7152, 0.0722][i] * ((v / 255 + 0.055) / 1.055) ** 2.4, 0);
    return 1.05 / (l + 0.05);
  });
  assert.ok(rapporto >= 3, `${rapporto}`);
  assert.deepEqual(await stile(page, "#s", ["transform"], "::before"), ["none"]);
  await page.locator("#r-s .drow-t").tap(); // si tocca il nome
  assert.equal(await acceso(page, "#s"), true);
  await dopo(page);
  assert.deepEqual(await stile(page, "#s", ["backgroundColor"]), [inchiostro]);
  assert.deepEqual(await stile(page, "#s", ["transform"], "::before"), ["matrix(1, 0, 0, 1, 20, 0)"]);
  assert.equal(await page.getByRole("switch", { name: "Testo grande" }).isChecked(), true);
  await contesto.close();
});

test("premuti: l'interruttore si stringe e la riga si scurisce, l'opzione si stringe; con «movimento ridotto» niente scale", async () => {
  for (const [ridotto, sw, op] of [["no-preference", "matrix(0.97, 0, 0, 0.97, 0, 0)", "matrix(0.98, 0, 0, 0.98, 0, 0)"], ["reduce", "none", "none"]]) {
    const { page, contesto } = await banco(misure(1440, { reducedMotion: ridotto }));
    const premi = async (sel) => {
      const r = await page.locator(sel).boundingBox();
      await page.mouse.move(r.x + r.width / 3, r.y + r.height / 2);
      await page.mouse.down();
      await dopo(page, 300);
    };
    await premi("#r-s");
    assert.deepEqual(await stile(page, "#r-s", ["backgroundColor"]), [velo], ridotto);
    assert.deepEqual(await stile(page, "#s", ["transform"]), [sw], ridotto);
    await page.mouse.up();
    assert.equal(await acceso(page, "#s"), true, "il rilascio arriva");
    await premi("#o-b");
    assert.deepEqual(await stile(page, "#o-b", ["transform"]), [op], ridotto);
    await page.mouse.up();
    assert.equal(await acceso(page, "#b"), true);
    await premi("#r-u"); // spento: niente
    assert.notEqual((await stile(page, "#r-u", ["backgroundColor"]))[0], velo);
    await page.mouse.up();
    await contesto.close();
  }
});

test("si ridisegnano dopo form.reset()", async () => {
  const { page, contesto } = await banco(misure(390));
  const tutto = async () => [await stile(page, "#o-a", ["boxShadow"]), await stile(page, "#s", ["backgroundColor"]), await stile(page, "#t", ["transform"], "::before")];
  const prima = await tutto();
  for (const s of ["#o-b", "#r-s", "#r-t"]) await page.locator(s).tap();
  await dopo(page);
  assert.notDeepEqual(await tutto(), prima);
  await page.getByRole("button", { name: "Azzera" }).tap();
  await dopo(page);
  assert.deepEqual(await tutto(), prima);
  await contesto.close();
});

test("tastiera: Tab arriva a opzioni e interruttori, anche nati dopo, con l'anello; Spazio accende", async () => {
  const { page, contesto } = await banco(misure(1440), `<div class="opt-qui">${opt("a", "checkbox", "x", "Uno", "Primo")}</div><div class="card">${riga("s", "Due")}</div>`);
  await page.evaluate((h) => document.querySelector("main").insertAdjacentHTML("beforeend", h), `<div class="card">${riga("z", "Nata dopo")}</div>`);
  for (const id of ["a", "s", "z"]) {
    await page.keyboard.press("Tab");
    assert.deepEqual(await page.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement.closest(".opt") ?? document.activeElement).outlineStyle]), [id, "solid"]);
    await page.keyboard.press("Space");
    assert.equal(await acceso(page, `#${id}`), true, id);
  }
  await contesto.close();
});

test("opzione a scelta unica: con le frecce il radio è segnato per Safari, e con data-anello l'anello c'è", async () => {
  const { page, contesto } = await banco();
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.locator("#b[data-anello]").count(), 1);
  await page.locator("#b").evaluate((e) => e.blur());
  await page.locator("#o-a").click();
  await page.locator("#a").evaluate((e) => e.setAttribute("data-anello", ""));
  assert.deepEqual(await page.locator("#a").evaluate((e) => [e === document.activeElement && !e.matches(":focus-visible"), getComputedStyle(e.closest(".opt")).outlineStyle]), [true, "solid"]);
  await contesto.close();
});

const stato = (page, id) => page.locator(`#${id}`).evaluate((e) => [e.checked, e.getAttribute("aria-busy")]);
const chiesti = (page) => page.evaluate(() => window.salva.map((d) => d.acceso));
const cambi = (page) => page.evaluate(() => window.cambi);
const finito = (page, ok, n = 0) => page.evaluate(([ok, n]) => window.salva[n].finito(ok), [ok, n]);

test("data-salva: il tocco non sposta, chiede; finito(true) sposta e lancia change una volta; la seconda volta nulla", async () => {
  const { page, contesto } = await banco(misure(390), `<form>${SALVA}</form>`);
  await page.locator("#r-s .drow-t").tap();
  await page.waitForFunction(() => window.salva.length === 1);
  assert.deepEqual(await stato(page, "s"), [false, "true"]);
  assert.deepEqual(await chiesti(page), [true]);
  assert.deepEqual(await cambi(page), []);
  await finito(page, true);
  assert.deepEqual(await stato(page, "s"), [true, null]);
  assert.deepEqual(await cambi(page), [["s", true]]);
  await finito(page, false);
  await finito(page, true);
  assert.deepEqual([await stato(page, "s"), (await cambi(page)).length], [[true, null], 1]);
  await page.locator("form").evaluate((f) => f.reset()); // «Annulla»: ciò che è salvato resta
  assert.equal(await acceso(page, "#s"), true);
  await contesto.close();
});

test("data-salva: finito(false) lascia tutto com'era, anche da acceso; un secondo clic nell'attesa non fa nulla", async () => {
  const { page, contesto } = await banco(misure(1440), SALVA);
  await page.locator("#t").click();
  await page.locator("#t").click();
  await page.locator("#r-t .drow-t").click();
  await dopo(page, 50);
  assert.deepEqual(await chiesti(page), [false]);
  assert.deepEqual(await stato(page, "t"), [true, "true"]);
  await finito(page, false);
  await finito(page, true); // già finito
  assert.deepEqual([await stato(page, "t"), await cambi(page)], [[true, null], []]);
  await page.locator("#t").click(); // si può riprovare
  await page.waitForFunction(() => window.salva.length === 2);
  await contesto.close();
});

test("data-salva: chi risponde subito dentro l'evento sposta lo stesso; l'evento risale dal contenitore", async () => {
  const { page, contesto } = await banco(misure(1440), `<div id="qui">${SALVA}</div>`);
  await page.evaluate(() => document.getElementById("qui").addEventListener("salva", (e) => e.detail.finito(true)));
  await page.locator("#s").click();
  await dopo(page, 100);
  assert.deepEqual([await stato(page, "s"), await chiesti(page), await cambi(page)], [[true, null], [true], [["s", true]]]);
  await contesto.close();
});

test("data-salva da tastiera: Spazio chiede, Tab ci arriva ancora, Spazio di nuovo non fa nulla", async () => {
  const { page, contesto } = await banco(misure(1440), SALVA);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await dopo(page, 50);
  assert.deepEqual([await chiesti(page), await stato(page, "s")], [[true], [false, "true"]]);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "s");
  await contesto.close();
});

test("data-salva: l'anello nel tondo compare solo dopo --durata-attesa, e gira; con «movimento ridotto» sta fermo", async () => {
  for (const [ridotto, animazioni] of [["no-preference", "appare, gira"], ["reduce", "appare"]]) {
    const { page, contesto } = await banco(misure(1440, { reducedMotion: ridotto }), SALVA);
    assert.deepEqual(await stile(page, "#s", ["content"], "::after"), ["none"]);
    assert.equal((await page.locator("#s").evaluate((e) => getComputedStyle(e).getPropertyValue("--durata-attesa"))).trim(), "1000ms");
    await page.evaluate(() => document.documentElement.style.setProperty("--durata-attesa", "600ms"));
    await page.locator("#s").click();
    await page.locator("#t").click();
    assert.deepEqual(await stile(page, "#s", ["opacity", "animationName", "width"], "::after"), ["0", animazioni, "16px"]);
    await dopo(page, 1100);
    assert.deepEqual(await stile(page, "#s", ["opacity"], "::after"), ["1"]);
    // dentro il tondo, anche quando è a destra: 2 + (28 − 16) / 2 = 8, e da acceso 52 − 2 − 22
    assert.deepEqual([await stile(page, "#s", ["left", "top"], "::after"), await stile(page, "#t", ["left"], "::after")], [["8px", "8px"], ["28px"]]);
    await finito(page, true);
    assert.deepEqual(await stile(page, "#s", ["content"], "::after"), ["none"]);
    await contesto.close();
  }
});

test("data-salva: un'attesa lunga dice «In corso», o le parole di data-attesa, anche dentro una finestra; un'attesa breve tace", async () => {
  const { page, contesto } = await banco(misure(1440), `${riga("s", "Uno", "data-salva")}${riga("t", "Due", 'data-salva data-attesa="Salvataggio in corso"')}<dialog id="d">${riga("z", "Tre", "data-salva")}</dialog>`);
  await page.evaluate(() => document.documentElement.style.setProperty("--durata-attesa", "300ms"));
  const voce = () => page.locator(".sr[aria-live]").innerText();
  await page.locator("#s").click();
  await dopo(page, 50);
  await finito(page, true);
  await dopo(page, 600);
  assert.equal(await voce(), "");
  for (const [n, id, parole] of [[1, "s", "In corso"], [2, "t", "Salvataggio in corso"], [3, "z", "In corso"]]) {
    if (id === "z") await page.evaluate(() => document.getElementById("d").showModal());
    await page.locator(`#${id}`).click();
    await dopo(page, 600);
    assert.equal(await voce(), parole, id);
    if (id === "z") assert.equal(await page.locator("#d .sr[aria-live]").count(), 1);
    await finito(page, false, n);
    await dopo(page, 50);
    assert.equal(await voce(), "");
  }
  await contesto.close();
});

test("data-salva: un interruttore nato dopo si comporta uguale", async () => {
  const { page, contesto } = await banco(misure(1440), "");
  await page.evaluate((h) => document.querySelector("main").insertAdjacentHTML("beforeend", h), SALVA);
  await page.locator("#s").click();
  await page.waitForFunction(() => window.salva.length === 1);
  assert.deepEqual(await stato(page, "s"), [false, "true"]);
  await contesto.close();
});

test("nella pagina: salva dopo l'attesa finta; quello che non riesce resta e lo dice", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390));
  await page.getByRole("switch", { name: "Elenco pubblico" }).tap();
  await page.getByRole("switch", { name: "Condividi il calendario" }).tap();
  await page.waitForFunction(() => document.getElementById("esito").textContent === "Non salvato. Riprova.");
  assert.equal(await page.getByRole("switch", { name: "Elenco pubblico" }).isChecked(), true);
  assert.equal(await page.getByRole("switch", { name: "Condividi il calendario" }).isChecked(), false);
  await contesto.close();
});

test("colori forzati: scelta e acceso si distinguono, il tondo si vede, l'anello di chi salva pure", async () => {
  for (const colorScheme of ["light", "dark"]) {
    const { page, contesto } = await banco(misure(1440, { forcedColors: "active", colorScheme }));
    assert.deepEqual(await stile(page, "#o-b", ["borderTopWidth", "borderTopStyle"]), ["1px", "solid"]);
    assert.deepEqual(await stile(page, "#o-a", ["borderTopWidth"]), ["2px"]);
    assert.equal((await page.locator("#o-a").boundingBox()).height, (await page.locator("#o-b").boundingBox()).height, "la scelta non sposta");
    const colori = async (id) => [(await stile(page, id, ["backgroundColor"]))[0], (await stile(page, id, ["backgroundColor"], "::before"))[0]];
    const [spento, attivo] = [await colori("#s"), await colori("#t")];
    assert.notEqual(spento[0], attivo[0], colorScheme);
    for (const [traccia, tondo] of [spento, attivo]) assert.notEqual(traccia, tondo, colorScheme);
    assert.equal((await stile(page, "#s", ["borderTopWidth"]))[0], "1px");
    await page.locator("#s").evaluate((e) => e.setAttribute("aria-busy", "true"));
    assert.notEqual((await stile(page, "#s", ["borderTopColor"], "::after"))[0], spento[1]);
    await contesto.close();
  }
});

test("dati peggiori: parole lunghissime e testo grande, a 360 e 390 col dito: nulla esce, contrasti e bersagli a posto", async () => {
  const lunga = "Precipitevolissimevolmenteprecipitevolissimevolmente";
  const html = `<fieldset class="fld"><legend class="fld-l">${lunga}</legend>${opt("a", "radio", "q", lunga, "nome.cognome.lunghissimo@associazionedivolontariato.example", "checked")}${opt("b", "radio", "q", "1.284.567.890.123,45&nbsp;€", "")}${opt("c", "checkbox", "r", "A", lunga, "disabled")}</fieldset><div class="card">${riga("s", lunga)}${riga("t", "A", "checked")}</div>`;
  for (const larghezza of [360, 390]) {
    for (const hash of ["", "#grande"]) {
      const { page, contesto } = await banco(misure(larghezza), html, hash);
      const r = await page.evaluate(esamina, true);
      assert.deepEqual([r.largo, r.contrasti, r.piccoli], [larghezza, [], []], `${larghezza}${hash}`);
      const fuori = await page.evaluate(() => [...document.querySelectorAll(".opt, .drow")].filter((e) => e.scrollWidth > e.clientWidth || [...e.children].some((f) => f.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5)).map((e) => e.id));
      assert.deepEqual(fuori, [], `${larghezza}${hash}`);
      await contesto.close();
    }
  }
});

test("senza script: l'opzione si sceglie e l'interruttore che salva è una casella normale", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  await page.getByRole("radio", { name: /Ridotta/ }).first().tap();
  assert.equal(await page.getByRole("radio", { name: /Ridotta/ }).first().isChecked(), true);
  await page.getByRole("switch", { name: "Elenco pubblico" }).tap();
  assert.equal(await page.getByRole("switch", { name: "Elenco pubblico" }).isChecked(), true);
  await contesto.close();
});

test("drow sola: una pillola larga quanto serve, alta come un pulsante; due di fila senza filo; si tocca tutta", async () => {
  for (const [larghezza, alta] of [[1440, 36], [390, 44]]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(larghezza));
    const pillole = page.locator(".drow.sola");
    const r = await pillole.evaluateAll((l) => l.map((e) => ({ alta: e.offsetHeight, larga: e.offsetWidth, filo: getComputedStyle(e).borderTopWidth, fondo: getComputedStyle(e).backgroundColor })));
    assert.equal(r.length, 3);
    for (const p of r) {
      assert.deepEqual([p.alta, p.filo, p.fondo], [alta, "0px", "rgb(255, 255, 255)"]);
      assert.ok(p.larga >= 44 && p.larga < 260, `larga ${p.larga}`);
    }
    assert.equal(await page.locator(".cam-fila>.btn:has(~.sola)").evaluate((e) => e.offsetHeight), alta);
    const primo = pillole.first();
    if (larghezza < 760) await primo.locator(".drow-t").tap(); else await primo.locator(".drow-t").click();
    assert.equal(await primo.locator(".sw").isChecked(), true);
    await contesto.close();
  }
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { forcedColors: "active" }));
  const p = page.locator(".drow.sola").first();
  assert.deepEqual(await p.evaluate((e) => [getComputedStyle(e).borderTopWidth, e.offsetHeight]), ["1px", 36]);
  await contesto.close();
});

test("l'anello del fuoco sta attorno a tutta l'etichetta, mai tagliato in finestra, riquadro, pannello e cella; anche in colori forzati", async () => {
  const casella = (id) => `<label class="casella"><input type="checkbox" id="${id}"><span>Gli avvisi</span></label>`;
  const una = (id) => `<label class="opt"><input type="radio" name="${id}" id="${id}"><span><strong>Uno</strong></span></label>`;
  const html = `<dialog class="foglio" id="f" aria-label="Scelte"><div class="sh-body">${una("in-finestra")}${casella("in-finestra-c")}</div></dialog>
    <div class="riquadro">${casella("in-riquadro")}${una("in-riquadro-o")}</div>
    <aside class="pannello">${una("in-pannello")}${casella("in-pannello-c")}</aside>
    <div class="card"><div class="tab-w"><table class="tab"><tbody><tr><td><label class="casella"><input type="checkbox" id="sola" aria-label="Scegli la riga"></label></td><td>Riga</td></tr></tbody></table></div></div>`;
  const guarda = (page, id) => page.locator(`#${id}`).evaluate((i) => {
    const l = i.parentElement, s = getComputedStyle(l), q = l.getBoundingClientRect(), fuori = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    const tagliato = [];
    for (let e = l.parentElement; e && e !== document.body; e = e.parentElement) {
      if (getComputedStyle(e).overflow === "visible") continue;
      const r = e.getBoundingClientRect();
      if (q.left - fuori < r.left - 0.5 || q.right + fuori > r.right + 0.5 || q.top - fuori < r.top - 0.5 || q.bottom + fuori > r.bottom + 0.5) tagliato.push(e.className);
    }
    return [s.outlineStyle, getComputedStyle(i).outlineStyle, tagliato];
  });
  for (const altro of [{}, { forcedColors: "active" }]) {
    const { page, contesto } = await banco(misure(1440, altro), html);
    for (const id of ["in-riquadro", "in-riquadro-o", "in-pannello", "in-pannello-c", "sola", "in-finestra", "in-finestra-c"]) {
      if (id === "in-finestra") await page.locator("#f").evaluate((d) => d.showModal());
      await page.keyboard.press("Shift"); // da tastiera: il fuoco dato da script vale come :focus-visible
      await page.locator(`#${id}`).focus();
      assert.deepEqual(await guarda(page, id), ["solid", "none", []], id);
    }
    await contesto.close();
  }
});

test("in una scheda, che taglia ciò che esce, l'anello di opzione e casella sta dentro", async () => {
  const html = `<div class="card"><label class="opt"><input type="checkbox" id="o"><span><strong>Uno</strong></span></label></div>
    <div class="card"><form><fieldset class="fld"><label class="casella"><input type="checkbox" id="c"><span>Due</span></label></fieldset></form></div>
    <div class="card pieno"><label class="opt"><input type="checkbox" id="p"><span><strong>Tre</strong></span></label></div>`;
  for (const [cls, dentro] of [["o", true], ["c", true], ["p", false]]) {
    const { page, contesto } = await banco(misure(1440), html);
    await page.keyboard.press("Shift");
    await page.locator(`#${cls}`).focus();
    const [stile, fuori] = await page.locator(`#${cls}`).evaluate((i) => { const s = getComputedStyle(i.parentElement); return [s.outlineStyle, parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset)]; });
    assert.equal(stile, "solid", cls);
    assert.equal(fuori <= 0, dentro, `${cls} ${fuori}`);
    assert.notEqual(await page.locator(`#${cls}`).evaluate((i) => getComputedStyle(i.parentElement).borderTopLeftRadius), "0px", cls);
    await contesto.close();
  }
});

test("casella in cima e in fondo a una scheda: col fuoco ha l'angolo della scheda, fuori il suo", async () => {
  const casella = (id) => `<label class="casella"><input type="checkbox" id="${id}"><span>Voce ${id}</span></label>`;
  const due = (a, b) => casella(a) + casella(b);
  const { page, contesto } = await banco(misure(1440), `<div class="card">${due("a", "b")}</div><div class="card"><form>${due("c", "d")}</form></div><div>${casella("e")}</div>`);
  const angoli = [];
  for (const id of ["a", "b", "c", "d", "e"]) {
    await page.keyboard.press("Tab");
    angoli.push(await page.evaluate(() => { const i = document.activeElement, s = getComputedStyle(i.parentElement); return `${i.id} ${s.borderTopLeftRadius} ${s.borderBottomLeftRadius}`; }));
  }
  assert.deepEqual(angoli, ["a 20px 12px", "b 12px 20px", "c 20px 12px", "d 12px 20px", "e 12px 12px"]);
  await contesto.close();
});

