// La forma «vetro» di barra, pannello, riepilogo e comandi, e il pannello che galleggia.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/pannello.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const FOTO = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='200'%3E%3Cpath fill='teal' d='M0 0H300V200H0z'/%3E%3C/svg%3E";
const muro = (n) => `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${Array.from({ length: n }, (_, i) => `<img id="f${i}" src="${FOTO}" alt="Foto ${i}" style="width:100%">`).join("")}</div>`;
const ICONA = (n) => `<svg class="ic ic-media" aria-hidden="true"><use href="pindot/icone.svg#${n}"/></svg>`;
const barra = (cls = "", comandi = true) => `<header class="bar ${cls}"><div class="bar-nav"><a class="bar-l bar-back" href="#x"><span class="bar-title">Raccolta</span></a></div>
  ${comandi ? `<div class="acts"><button type="button" class="btn pri">Scegli</button><button type="button" class="btn ib" aria-label="Scarica">${ICONA("download")}</button><button type="button" class="btn pericolo">Elimina</button></div>` : ""}
  <div class="bar-stato"><span class="pill tinta-verde">Salvato</span></div></header>`;
const riepilogo = (cls = "") => `<div class="card riepilogo ${cls}"><div class="riepilogo-t"><strong>12 foto scelte</strong><span class="hint">Da 2 schede</span></div>
  <div class="cerca"><input class="inp" type="search" aria-label="Cerca" placeholder="Cerca"></div>
  <fieldset class="fld"><legend class="sr">Quali</legend><div class="choice"><label><input type="radio" name="q" checked><span>Tutte</span></label><label><input type="radio" name="q"><span>Scelte</span></label></div></fieldset>
  <div class="slider-riga"><input type="range" class="slider" value="30" aria-label="Grandezza"></div>
  <span class="err">Spazio insufficiente</span>
  <div class="riepilogo-az"><button type="button" class="btn pri" id="copia">Copia</button></div></div>`;
const pannello = (cls = "") => `<aside class="pannello ${cls}" aria-label="Foto scelta"><h2 class="scheda-t">Foto scelta</h2>
  <div class="fld"><label class="fld-l" for="t">Titolo</label><input class="inp" id="t"></div><span class="err">Scrivi il titolo</span><span class="err" id="vuoto"></span>
  <p class="hint">6000 per 4000</p>
  <div class="choice"><label><input type="radio" name="f" checked><span>Intera</span></label><label><input type="radio" name="f"><span>Quadrata</span></label></div>
  <div class="slider-riga"><input type="range" class="slider" value="30" aria-label="Luce"></div>
  <label class="drow"><span class="drow-t">Visibile</span><input type="checkbox" role="switch" class="sw"></label>
  <label class="casella"><input type="checkbox"><span>Con la data</span></label>
  <p><span class="pill tinta-arancio">Da rivedere</span></p>
  <button type="button" class="btn passo"><b>2</b>Verifica</button>
  <button type="button" class="btn">Scarica</button><button type="button" class="btn pericolo" id="via">Elimina</button></aside>`;

async function banco(larghezza, html, altro) {
  const r = await apri(amb.browser, amb.url(PAGINA), misure(larghezza, altro));
  // alla radice: i percorsi delle icone sono «pindot/…»
  await r.page.route(amb.url("banco"), (x) => x.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="pindot/tema.css"><link rel="stylesheet" href="pindot/pindot.css"><script src="pindot/pindot.js" defer></script><title>Banco</title></head><body>${html}</body></html>` }));
  await r.page.goto(amb.url("banco"));
  await r.page.evaluate(() => document.fonts.ready);
  await r.page.waitForTimeout(250);
  return r;
}
const stile = (page, sel, nomi, pseudo = null) => page.locator(sel).first().evaluate((e, [nomi, p]) => nomi.map((n) => getComputedStyle(e, p)[n]), [nomi, pseudo]);
const rett = (page, sel) => page.locator(sel).first().evaluate((e) => { const q = e.getBoundingClientRect(); return { x: q.left, r: q.right, y: q.top, b: q.bottom, w: q.width, h: q.height }; });
const scorri = async (page, y) => { await page.evaluate((y) => scrollTo(0, y), y); await page.waitForTimeout(100); };
const trasparenzaRidotta = async (contesto, page) => {
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await page.waitForTimeout(300);
};

const BIANCO = "rgb(255, 255, 255)", NIENTE = "rgba(0, 0, 0, 0)";
const OMBRA_ALTA = "rgba(0, 0, 0, 0.06) 0px 0px 0px 1px, rgba(0, 0, 0, 0.08) 0px 2px 8px 0px, rgba(0, 0, 0, 0.1) 0px 12px 32px 0px";
const pillola = (cls = "") => `<div class="comandi ${cls}" role="group" aria-label="Vista"><button type="button" class="btn ib" aria-label="Riduci">${ICONA("minus")}</button><span>75 %</span>
  <label class="drow sola"><span class="drow-t">Margini</span><input type="checkbox" role="switch" class="sw"></label>
  <a class="btn" href="#x" aria-current="true">Dettagli</a><button type="button" class="btn">Ritaglia</button><button type="button" class="btn pericolo">Rimuovi</button></div>`;
const FASCE = '<input type="range" class="slider fasce" min="0" max="100" value="0" style="--fascia-1:.33;--fascia-2:.66" aria-label="Stato">';
const tutto = (cls) => `${barra(cls)}<main>${riepilogo(cls)}${pannello(cls)}${muro(12)}</main>`;

test("senza «vetro» niente cambia: veli, sfocatura, ombra, fondi e colori di sempre", async () => {
  const { page, contesto, errori } = await banco(1440, tutto(""));
  for (const sel of [".bar-l", ".acts", ".pannello"]) assert.deepEqual(await stile(page, sel, ["backgroundColor", "backdropFilter", "boxShadow"]), ["color(srgb 1 1 1 / 0.82)", "blur(20px)", OMBRA_ALTA], sel);
  assert.deepEqual(await stile(page, ".riepilogo", ["backgroundColor", "backdropFilter", "boxShadow"]), [BIANCO, "none", OMBRA_ALTA]);
  assert.equal((await stile(page, ".bar", ["content"], "::before"))[0], '""');
  assert.deepEqual(await stile(page, ".pannello .err", ["backgroundColor", "paddingLeft"]), [NIENTE, "0px"]);
  assert.deepEqual(await stile(page, "#via", ["color", "backgroundColor"]), ["rgb(179, 38, 30)", "rgb(236, 233, 225)"]);
  assert.deepEqual(await stile(page, ".passo>b", ["borderTopColor"]), ["rgb(140, 138, 130)"]);
  assert.deepEqual(await stile(page, ".pannello .pill", ["backgroundColor"]), ["rgba(254, 166, 104, 0.38)"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("con «vetro»: fondo, sfocatura, orlo; errore su fondo pieno, pericolo più scuro, tinte opache, premuto e conferma come prima", async () => {
  const { page, contesto, errori } = await banco(1440, tutto("vetro"));
  await page.evaluate((h) => document.querySelector("main").insertAdjacentHTML("afterbegin", h), pillola("vetro"));
  for (const sel of [".bar-l", ".acts", ".bar-stato", ".pannello", ".riepilogo", ".comandi"]) {
    const [fondo, sfoca, ombra] = await stile(page, sel, ["backgroundColor", "backdropFilter", "boxShadow"]);
    assert.deepEqual([fondo, sfoca], ["rgba(255, 255, 255, 0.76)", "blur(24px) saturate(1.5)"], sel);
    assert.match(ombra, /^rgba\(255, 255, 255, 0\.55\) 0px 0px 0px 1px inset/, sel);
  }
  for (const dove of [".pannello", ".riepilogo"]) assert.deepEqual(await stile(page, `${dove} .err`, ["backgroundColor", "borderTopLeftRadius"]), [BIANCO, "12px"], dove);
  assert.equal(await page.locator("#vuoto").isVisible(), false);
  assert.ok((await rett(page, ".pannello .err")).w < 200, "l'errore non è largo quanto il pannello");
  assert.notEqual((await stile(page, "#via", ["color"]))[0], "rgb(179, 38, 30)");
  assert.deepEqual(await stile(page, ".pannello .pill", ["backgroundColor"]), ["rgb(255, 225, 204)"]);
  const rosso = ["rgb(179, 38, 30)", BIANCO];
  await page.locator("#via").evaluate((e) => e.classList.add("conferma"));
  await page.waitForTimeout(300);
  assert.deepEqual(await stile(page, "#via", ["backgroundColor", "color"]), rosso);
  await page.locator("#via").evaluate((e) => e.classList.remove("conferma"));
  await page.locator("#via").hover();
  await page.mouse.down();
  await page.waitForTimeout(300);
  assert.deepEqual(await stile(page, "#via", ["backgroundColor", "color"]), rosso);
  await page.mouse.up();
  // il passaggio su Indietro resta di vetro: il solo colore del passaggio lascerebbe la foto
  await page.locator(".bar-back").hover();
  await page.waitForTimeout(300);
  assert.match((await stile(page, ".bar-back", ["backgroundImage"]))[0], /gradient/);
  assert.equal((await stile(page, ".bar-back", ["backgroundColor"]))[0], "rgba(255, 255, 255, 0.76)");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("--barra-sfocatura:none sull'elemento spegne la sfocatura di un pannello di vetro, il resto resta", async () => {
  const { page, contesto } = await banco(1440, `<aside class="pannello vetro" style="--barra-sfocatura:none">Foto</aside>`);
  assert.deepEqual(await stile(page, ".pannello", ["backgroundColor", "backdropFilter"]), ["rgba(255, 255, 255, 0.76)", "none"]);
  await contesto.close();
});

const SCHEDA = '<div class="card pieno"><span class="err">Manca la data</span><span class="err blocco">Controlla i campi</span><button type="button" class="btn pericolo">Togli</button></div>';

test("dentro il vetro, finestre, riquadri e schede hanno errore e pericolo di sempre", async () => {
  const dentro = `<dialog class="foglio" open><div class="sh-body">${SCHEDA}<span class="err">Manca</span><button type="button" class="btn pericolo">Butta</button></div></dialog>
    <div class="riquadro" popover="manual" id="r"><span class="err">Manca</span><button type="button" class="btn pericolo">Butta</button></div>${SCHEDA}`;
  const { page, contesto, errori } = await banco(1440, `<aside class="pannello">${dentro}</aside><aside class="pannello vetro">${dentro.replace('id="r"', 'id="rv"')}</aside><div class="card riepilogo vetro"><div class="riepilogo-t">${dentro.replace('id="r"', 'id="rr"')}</div></div>`);
  const leggi = (sel) => page.locator(sel).evaluate((p) => [...p.querySelectorAll(".err,.btn.pericolo")].map((e) => {
    const q = getComputedStyle(e);
    return [e.textContent, q.color, q.paddingLeft, q.borderTopLeftRadius, e.matches(".err:not(.blocco)") && !e.closest(".card:not(.riepilogo)") ? q.backgroundColor : ""].join(" ");
  }));
  const fondo = (sel) => stile(page, sel, ["backgroundColor"]);
  const fuori = await leggi(".pannello:not(.vetro)");
  assert.equal(fuori.length, 10);
  for (const sel of [".pannello.vetro", ".riepilogo.vetro"]) {
    assert.deepEqual(await leggi(sel), fuori, sel);
    for (const dove of [" .card:not(.riepilogo,dialog .card)", " dialog .card"]) {
      assert.notEqual((await fondo(`${sel}${dove} .err.blocco`))[0], BIANCO, "il fondo dell'avviso in blocco resta");
      assert.equal((await fondo(`${sel}${dove} .err:not(.blocco)`))[0], NIENTE, sel);
    }
  }
  assert.deepEqual(errori, []);
  await contesto.close();
});

// contrasti sui pixel: uno scatto con scritte e icone invisibili dà i fondi veri, col vetro composto sopra ciò che sta dietro
async function contrasti(page) {
  const voci = await page.evaluate(() => {
    const rgba = (s) => { const n = s.match(/-?[\d.]+/g).map(Number); return s.startsWith("color(") ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1]; };
    const voci = [];
    const aggiungi = (nome, q, colore, soglia) => { if (q.width && q.height && q.bottom <= innerHeight && q.top >= 0) voci.push({ nome, x: q.left, y: q.top, w: q.width, h: q.height, colore: rgba(colore), soglia }); };
    const giro = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    while (giro.nextNode()) {
      const n = giro.currentNode, el = n.parentElement;
      if (!n.textContent.trim() || !el.closest(".vetro") || el.closest(".sr") || !el.checkVisibility()) continue;
      r.selectNodeContents(n);
      aggiungi(n.textContent.trim(), r.getBoundingClientRect(), getComputedStyle(el).color, 4.5);
    }
    for (const i of document.querySelectorAll(".vetro .ic")) aggiungi("icona", i.getBoundingClientRect(), getComputedStyle(i).color, 3);
    return voci;
  });
  // contorni e corsie: il punto del controllo e il punto subito fuori
  const controlli = await page.evaluate(() => [
    ...[...document.querySelectorAll(".vetro .passo>b")].map((e) => { const q = e.getBoundingClientRect(); return { nome: "contorno del passo", dentro: [q.left + 0.7, q.top + q.height / 2], fuori: [q.left - 3, q.top + q.height / 2] }; }),
    ...[...document.querySelectorAll(".vetro .sw")].map((e) => { const q = e.getBoundingClientRect(); return { nome: "interruttore spento", dentro: [q.right - 6, q.top + q.height / 2], fuori: [q.right + 3, q.top + q.height / 2] }; }),
    ...[...document.querySelectorAll(".vetro .slider.fasce")].flatMap((e) => { const q = e.getBoundingClientRect(); return [["verde", .2], ["arancio", .5], ["rossa", .85]].map(([n, x]) => ({ nome: "fascia " + n, dentro: [q.left + q.width * x, q.top + q.height / 2], fuori: [q.left + q.width * x, q.top + q.height / 2 - 8] })); }),
    ...[...document.querySelectorAll(".vetro .slider:not(.fasce)")].map((e) => { const q = e.getBoundingClientRect(); return { nome: "corsia dello slider", dentro: [q.left + q.width * 0.8, q.top + q.height / 2], fuori: [q.left + q.width * 0.8, q.top + q.height / 2 - 8] }; }),
  ].filter((c) => c.dentro[1] < innerHeight));
  const scatto = async () => (await page.screenshot()).toString("base64");
  const pieno = await scatto();
  const via = await page.addStyleTag({ content: "*,*::placeholder{color:transparent !important;transition:none !important}" });
  await page.waitForTimeout(100);
  const vuoto = await scatto();
  await via.evaluate((e) => e.remove());
  return page.evaluate(async ([pieno, vuoto, voci, controlli]) => {
    const pixel = async (b64) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = new OffscreenCanvas(img.width, img.height).getContext("2d"); c.drawImage(img, 0, 0);
      return (x, y) => Array.from(c.getImageData(Math.floor(x * devicePixelRatio), Math.floor(y * devicePixelRatio), 1, 1).data.slice(0, 3));
    };
    const [conScritte, senza] = [await pixel(pieno), await pixel(vuoto)];
    const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((s, k, i) => { const v = c[i] / 255; return s + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
    const rapporto = (a, b) => (Math.max(luce(a), luce(b)) + 0.05) / (Math.min(luce(a), luce(b)) + 0.05);
    const testi = voci.map(({ nome, x, y, w, h, colore, soglia }) => {
      let peggio = 99;
      for (let i = 1; i < 8; i++) for (let j = 1; j < 4; j++) {
        const sotto = senza(x + w * i / 8, y + h * j / 4);
        const sopra = [0, 1, 2].map((k) => colore[k] * colore[3] + sotto[k] * (1 - colore[3]));
        peggio = Math.min(peggio, rapporto(sopra, sotto));
      }
      return { nome, rapporto: peggio, soglia };
    });
    return [...testi, ...controlli.map(({ nome, dentro, fuori }) => ({ nome, rapporto: rapporto(conScritte(...dentro), conScritte(...fuori)), soglia: 3 }))];
  }, [pieno, vuoto, voci, controlli]);
}

for (const [nome, dietro] of [["nero", "black"], ["bianco", "white"]]) {
  test(`dietro il ${nome} pieno: testi a 4,5:1, contorni, corsie e icone a 3:1`, async (t) => {
    const html = `${barra("vetro")}<main style="display:grid;grid-template-columns:1fr var(--larghezza-pannello);gap:var(--spazio-4);padding:var(--spazio-4);align-items:start"><div>${riepilogo("vetro")}${pillola("vetro")}</div>${pannello("vetro").replace("</aside>", FASCE + SCHEDA + "</aside>")}</main>`;
    const { page, contesto } = await banco(1440, html, { deviceScaleFactor: 2 }); // a 1x il filetto da 1,5 px sfuma
    await page.setViewportSize({ width: 1440, height: 1300 });
    await page.addStyleTag({ content: `html,body{background:${dietro}}` });
    await page.waitForTimeout(200);
    const tutti = await contrasti(page);
    assert.ok(tutti.length > 25, `${tutti.length} voci`);
    for (const chi of ["contorno del passo", "interruttore spento", "corsia dello slider", "icona", "Scrivi il titolo", "Elimina", "Da rivedere", "Manca la data", "Controlla i campi", "Togli", "75 %", "Margini", "Dettagli", "Ritaglia", "Rimuovi", "fascia verde", "fascia arancio", "fascia rossa"]) assert.ok(tutti.some((v) => v.nome === chi), chi);
    for (const soglia of [4.5, 3]) {
      const min = tutti.filter((v) => v.soglia === soglia).sort((a, b) => a.rapporto - b.rapporto)[0];
      t.diagnostic(`soglia ${soglia}: minimo ${min.rapporto.toFixed(2)} («${min.nome}»)`);
    }
    for (const v of tutti.filter((v) => ["Elimina", "Scrivi il titolo", "6000 per 4000"].includes(v.nome) || v.nome.startsWith("co") || v.nome.startsWith("interr") || v.nome.startsWith("fascia") || ["75 %", "Rimuovi"].includes(v.nome))) t.diagnostic(`${v.nome}: ${v.rapporto.toFixed(2)}`);
    assert.deepEqual(tutti.filter((v) => v.rapporto < v.soglia).map((v) => `${v.nome} ${v.rapporto.toFixed(2)}`), []);
    await contesto.close();
  });
}

test("barra di vetro: niente veli, la foto accanto alle pillole si tocca, in alto e in basso", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto, errori } = await banco(w, `${barra("vetro")}<main>${muro(20)}</main>`);
    for (const p of ["::before", "::after"]) assert.equal((await stile(page, ".bar", ["content"], p))[0], "none", p);
    await scorri(page, 200);
    const punti = await page.evaluate(() => {
      const b = document.querySelector(".bar-l").getBoundingClientRect(), a = document.querySelector(".acts").getBoundingClientRect();
      // in alto sotto la pillola del nome, di lato a quella dei comandi, e sul bordo della finestra
      const punti = [[40, b.bottom + 4], [8, b.top + b.height / 2], [30, a.top + a.height / 2], [40, a.bottom + 6]];
      return punti.map(([x, y]) => { const el = document.elementFromPoint(x, y); return el.closest(".bar") ? "barra" : el.tagName; });
    });
    assert.ok(!punti.includes("barra") && punti.filter((t) => t === "IMG").length >= 2, `${w} ${punti}`);
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("fissa e di vetro: da 760 è la barra intera, col filo sotto e niente dentro; al telefono le pillole", async () => {
  const { page, contesto } = await banco(1440, `${barra("fissa vetro")}<main>${muro(20)}</main>`);
  assert.deepEqual(await stile(page, ".bar", ["backgroundColor", "backdropFilter", "borderBottomWidth", "borderBottomColor", "boxShadow"]),
    ["rgba(255, 255, 255, 0.76)", "blur(24px) saturate(1.5)", "1px", "rgba(28, 27, 25, 0.12)", "none"]);
  for (const sel of [".bar-l", ".acts"]) assert.deepEqual(await stile(page, sel, ["backgroundColor", "backdropFilter", "boxShadow"]), [NIENTE, "none", "none"], sel);
  await page.locator(".bar-back").hover();
  await page.waitForTimeout(300);
  assert.deepEqual(await stile(page, ".bar-back", ["backgroundColor", "backgroundImage"]), ["rgba(28, 27, 25, 0.07)", "none"]);
  await page.setViewportSize({ width: 700, height: 844 });
  await page.mouse.move(0, 400);
  await page.waitForTimeout(300);
  assert.deepEqual(await stile(page, ".bar", ["backgroundColor", "backdropFilter"]), [NIENTE, "none"]);
  assert.equal((await stile(page, ".acts", ["backgroundColor"]))[0], "rgba(255, 255, 255, 0.76)");
  await contesto.close();
});

const righe = (n) => Array.from({ length: n }, (_, i) => `<p><button type="button" class="btn" id="n${i}">Riga ${i}</button></p>`).join("");

test("galleggia da 760: a destra o a sinistra, sotto la barra, largo 320, alto quanto contiene e oltre scorre", async () => {
  for (const [w, cls, barraCls] of [[760, "", ""], [1440, "vetro", "vetro"], [1440, "a-sinistra", "fissa"]]) {
    const { page, contesto, errori } = await banco(w, `${barra(barraCls)}<main>${pannello(`galleggia ${cls}`)}${righe(40)}</main>`);
    const larghezza = await page.evaluate(() => document.documentElement.clientWidth);
    for (const y of [0, 600]) {
      await scorri(page, y);
      const [p, b] = [await rett(page, ".pannello"), await rett(page, ".bar")];
      assert.equal(p.w, 320);
      assert.equal(cls === "a-sinistra" ? p.x : larghezza - p.r, 16, `${w} ${cls}`);
      assert.ok(Math.abs(p.y - b.b - (barraCls === "fissa" ? 24 : 12)) <= 1, `${w} ${y}: ${p.y} sotto ${b.b}`);
      assert.ok(p.b <= 844 - 12 + 1);
    }
    assert.deepEqual(await stile(page, ".pannello", ["position", "zIndex", "overflowY"]), ["fixed", "10", "auto"]);
    await page.locator(".pannello").evaluate((e) => { e.innerHTML = "<p>Poco</p>"; });
    assert.ok((await rett(page, ".pannello")).h < 100, "alto quanto contiene");
    assert.deepEqual(await stile(page, "body", ["paddingBottom"]), ["0px"], "al computer la pagina non cambia");
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("galleggia sotto il riepilogo che resta in alto", async () => {
  const { page, contesto } = await banco(1440, `${barra("vetro")}<main>${riepilogo("vetro")}${pannello("galleggia vetro")}${righe(60)}</main>`);
  for (const y of [0, 900]) {
    await scorri(page, y);
    const [p, r] = [await rett(page, ".pannello"), await rett(page, ".riepilogo")];
    assert.ok(p.y >= r.b, `a ${y}: pannello a ${p.y}, riepilogo fino a ${r.b}`);
    if (y) assert.ok(p.y - r.b <= 14, `a ${y}: ${p.y - r.b}`);
    assert.ok(p.b <= 844);
  }
  await contesto.close();
});

for (const comandi of [true, false]) {
  test(`galleggia al telefono ${comandi ? "sopra la pillola dei comandi" : "senza comandi"}: in basso, ultima riga e fuoco non coperti, il riepilogo scorre`, async () => {
    const { page, contesto, errori } = await banco(390, `${barra("vetro", comandi)}<main>${riepilogo("vetro")}${righe(40)}${pannello("galleggia vetro a-sinistra")}</main>`);
    let p = await rett(page, ".pannello");
    assert.deepEqual([p.x, p.r], [16, 374]);
    assert.ok(p.h <= 844 * 0.4 + 0.5, `${p.h}`);
    const sotto = comandi ? (await rett(page, ".acts")).y - 12 : 844 - 12;
    assert.ok(Math.abs(p.b - sotto) <= 1, `finisce a ${p.b}, atteso ${sotto}`);
    assert.equal((await stile(page, ".riepilogo", ["position"]))[0], "static");
    await scorri(page, 100000);
    assert.ok((await rett(page, "#n39")).b <= p.y, "ultima riga sotto il pannello");
    assert.ok((await rett(page, ".riepilogo")).b < 0, "il riepilogo è scorso via");
    // fuoco: in giù e in su, mai dietro il pannello né sotto la barra
    await scorri(page, 0);
    await page.locator("#n0").focus();
    const male = [];
    for (const [tasto, volte] of [["Tab", 39], ["Shift+Tab", 39]]) {
      for (let i = 0; i < volte; i++) {
        await page.keyboard.press(tasto);
        const q = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return { id: document.activeElement.id, y: r.top, b: r.bottom }; });
        if (q.b > p.y + 0.5 || q.y < (await rett(page, ".bar")).b - 0.5) male.push(`${tasto} ${q.id} ${q.y}-${q.b}`);
      }
    }
    assert.deepEqual(male, []);
    // il fuoco dentro il pannello non muove la pagina
    await scorri(page, 500);
    await page.locator("#via").focus();
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => scrollY), 500);
    // nascosto non lascia niente: né il pannello, né spazio, e il riepilogo torna fermo
    const spazio = () => page.evaluate(() => [getComputedStyle(document.documentElement).scrollPaddingBottom, getComputedStyle(document.body).paddingBottom, getComputedStyle(document.querySelector(".riepilogo")).position]);
    await page.locator(".pannello").evaluate((e) => { e.hidden = true; });
    const [giu, corpo, pos] = await spazio();
    assert.equal(await page.locator(".pannello").isVisible(), false);
    assert.equal(pos, "sticky");
    assert.ok(parseFloat(corpo) < 120 && (parseFloat(giu) || 0) < 120, `${giu} ${corpo}`);
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

test("trasparenza ridotta: bianco pieno e i valori di fuori, anche in «compatta»", async () => {
  for (const radice of ["", "compatta"]) {
    for (const barraCls of ["vetro", "fissa vetro"]) {
      const { page, contesto } = await banco(1440, `${barra(barraCls)}<main>${riepilogo("vetro")}${pannello("vetro")}${pillola("vetro")}${FASCE}</main>`);
      await page.evaluate((c) => { if (c) document.documentElement.classList.add(c); }, radice);
      await trasparenzaRidotta(contesto, page);
      for (const sel of [barraCls === "vetro" ? ".bar-l" : ".bar", ".pannello", ".riepilogo", ".comandi"]) assert.deepEqual(await stile(page, sel, ["backgroundColor", "backdropFilter"]), [BIANCO, "none"], sel);
      assert.equal((await stile(page, ".comandi", ["--fasce-tono"]))[0] || "", "");
      assert.deepEqual(await stile(page, "#via", ["color"]), ["rgb(179, 38, 30)"], "il pericolo torna del suo colore");
      assert.deepEqual(await stile(page, ".passo>b", ["borderTopColor"]), ["rgb(140, 138, 130)"]);
      assert.deepEqual(await stile(page, ".pannello .btn:not(.passo,.pericolo)", ["backgroundColor"]), ["rgb(236, 233, 225)"]);
      assert.deepEqual(await stile(page, ".pannello .choice", ["backgroundColor"]), ["rgb(239, 237, 231)"]);
      await contesto.close();
    }
  }
});

test("colori forzati: pannello, riepilogo, pillole e barra fissa hanno il bordo", async () => {
  for (const barraCls of ["vetro", "fissa vetro"]) {
    const { page, contesto } = await banco(1440, `${barra(barraCls)}<main>${riepilogo("vetro")}${pannello("vetro galleggia")}</main>`, { forcedColors: "active" });
    for (const sel of [".pannello", ".riepilogo", ...(barraCls === "vetro" ? [".bar-l", ".acts"] : [])]) assert.deepEqual(await stile(page, sel, ["borderTopStyle", "borderTopWidth"]), ["solid", "1px"], sel);
    if (barraCls === "fissa vetro") assert.deepEqual(await stile(page, ".bar", ["borderBottomStyle", "borderBottomWidth"]), ["solid", "1px"]);
    await contesto.close();
  }
});

test("stampa e schermo bassissimo: il riepilogo è una scheda come le altre, il pannello che galleggia un blocco", async () => {
  const { page, contesto } = await banco(1440, `<main>${riepilogo("vetro")}${pannello("galleggia vetro alto")}</main>`);
  await page.setViewportSize({ width: 900, height: 400 });
  assert.deepEqual(await stile(page, ".riepilogo", ["backgroundColor", "backdropFilter", "position"]), [BIANCO, "none", "static"]);
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(await stile(page, ".pannello", ["position", "maxHeight", "overflowY"]), ["static", "none", "visible"]);
  assert.deepEqual(await stile(page, ".riepilogo", ["backgroundColor", "backdropFilter"]), [BIANCO, "none"]);
  await contesto.close();
});

test("galleggia su uno schermo basso e largo: il riepilogo lascia libero il lato del pannello, solo se il pannello si vede", async () => {
  for (const [barraCls, lato] of [["vetro", ""], ["fissa vetro", ""], ["vetro", "a-sinistra"]]) {
    const { page, contesto, errori } = await banco(844, `${barra(barraCls)}<main>${riepilogo("vetro")}${pannello(`galleggia vetro ${lato}`)}${righe(40)}</main>`);
    const largo = async () => (await rett(page, ".riepilogo")).w;
    for (const [w, h] of [[844, 390], [844, 421], [1000, 400]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      await scorri(page, 0);
      const [p, r] = [await rett(page, ".pannello"), await rett(page, ".riepilogo")];
      const nome = `${barraCls} ${lato} ${w}×${h}`;
      if (h > 420) assert.ok(p.y >= r.b, `${nome}: sotto il riepilogo`);
      else assert.ok(lato ? r.x >= p.r + 8 : r.r <= p.x - 8, `${nome}: pannello ${p.x}–${p.r}, riepilogo ${r.x}–${r.r}`);
      const tocca = await page.evaluate(() => { const q = copia.getBoundingClientRect(); return document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.id; });
      if (h !== 421) assert.equal(tocca, "copia", nome);
    }
    await page.setViewportSize({ width: 844, height: 390 });
    const stretto = await largo();
    await page.locator(".pannello").evaluate((e) => { e.hidden = true; });
    assert.ok(await largo() > stretto + 300, "nascosto il pannello, il riepilogo torna intero");
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});
