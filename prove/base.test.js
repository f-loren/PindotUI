// La base della libreria, vista dal campionario.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RADICE, PEZZI, avvia, misure, apri } = require("./aiuto");

const leggi = (f) => fs.readFileSync(path.join(RADICE, f), "utf8");
const BASE = "campionario/pezzi/base.html";
const INDICE = "campionario/index.html";
const RUOLI = ["didascalia", "secondario", "testo", "titolo-3", "titolo-2", "titolo-1", "cifra"];

let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const inBase = async (larghezza = 390, hash = "") => apri(amb.browser, amb.url(BASE + hash), misure(larghezza));

// quanti pixel scuri (inchiostro) ha un elemento: la trama del fondo è chiara e non conta
async function inchiostro(page, el) {
  const png = (await el.screenshot()).toString("base64");
  return page.evaluate(async (dati) => {
    const img = new Image();
    img.src = "data:image/png;base64," + dati;
    await img.decode();
    const tela = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const c = tela.getContext("2d");
    c.drawImage(img, 0, 0);
    const p = c.getImageData(0, 0, img.width, img.height).data;
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i] < 120) n++;
    return n;
  }, png);
}

const simboli = () => [...leggi("pindot/icone.svg").matchAll(/<symbol id="([^"]+)" viewBox="0 0 24 24">(.*)<\/symbol>/g)].map((m) => [m[1], m[2]]);
// i nomi dei colori della libreria: tutto ciò che :root di pindot.css definisce, tranne il carattere
const nomiRadice = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").match(/:root\s*\{([^}]*)\}/)[1].matchAll(/--([\w-]+)\s*:\s*([^;]+)/g)];
const COLORI = nomiRadice(leggi("pindot/pindot.css")).filter(([, , v]) => !v.includes("--carattere-")).map((m) => m[1]);
test("tutte le icone sono nel campionario e ognuna disegna qualcosa", async () => {
  const { page, contesto, errori } = await inBase();
  const voci = await page.locator(".cam-icone li").evaluateAll((li) => li.map((v) => [v.textContent.trim(), v.querySelector("use").getAttribute("href").split("#")[1]]));
  assert.ok(simboli().length >= 40);
  assert.deepEqual(voci, simboli().map(([n]) => [n, n]));
  const vuote = [];
  for (const [n] of simboli()) {
    if ((await inchiostro(page, page.locator(`.cam-icone use[href$="#${n}"]`).locator(".."))) < 8) vuote.push(n);
  }
  assert.deepEqual(vuote, []);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("le quattro taglie hanno il tratto dei token e si vede", async () => {
  const { page, contesto } = await inBase();
  for (const [taglia, lato, tratto] of [["piccola", 16, 2.25], ["media", 20, 1.8], ["grande", 24, 1.5], ["ampia", 40, 1.5]]) {
    const icona = page.locator(`[data-taglia="${taglia}"] svg`).first();
    const s = await icona.evaluate((el) => {
      const c = getComputedStyle(el);
      return { lato: parseFloat(c.width), tratto: parseFloat(c.strokeWidth), colore: c.stroke, riempie: c.fill };
    });
    assert.deepEqual([s.lato, s.tratto, s.riempie], [lato, tratto, "none"], taglia);
    assert.ok((s.tratto * s.lato) / 24 >= 1.49, `${taglia}: tratto sottile`);
    assert.ok((await inchiostro(page, icona)) > 8, `${taglia}: non si vede`);
  }
  await contesto.close();
});

test("ogni colore della libreria è nel campionario", () => {
  assert.ok(COLORI.length >= 40);
  const html = leggi(BASE);
  assert.deepEqual(COLORI.filter((n) => !["barra-sfocatura", "barra-ombra"].includes(n) && !html.includes(`--cam-c:var(--${n})`)), []);
});

test("le regole di base della libreria arrivano agli stili calcolati", async () => {
  // solo la libreria, senza il foglio del campionario che ne ritocca alcune
  const contesto = await amb.browser.newContext(misure(390));
  const page = await contesto.newPage();
  await page.setContent(`<meta name="viewport" content="width=device-width"><style>${leggi("pindot/tema.css")}${leggi("pindot/pindot.css")}</style>
    <a href="#">a</a><div style="font-size:12px"><button>b</button><input><textarea></textarea><select><option>c</option></select></div>
    <span class="sr">testo</span><h1>titolo</h1><strong>forte</strong><i style="color:var(--puntini)"></i>`);
  const s = await page.evaluate(() => {
    const st = (sel) => getComputedStyle(document.querySelector(sel));
    const body = st("body");
    const sr = document.querySelector(".sr").getBoundingClientRect();
    return {
      trama: body.backgroundImage.startsWith("radial-gradient") && body.backgroundImage.includes(st("i").color),
      passo: [body.backgroundSize, body.backgroundPosition],
      tocco: [...document.querySelectorAll("body, a, button, input")].map((e) => getComputedStyle(e).webkitTapHighlightColor),
      azione: [st("a").touchAction, st("button").touchAction],
      nascosto: [sr.width, sr.height, st(".sr").position, st(".sr").overflow, st(".sr").clipPath],
      scorrimento: st("html").overscrollBehaviorY,
      adatta: st("html").webkitTextSizeAdjust,
      famiglie: [...document.querySelectorAll("button, input, textarea, select")].map((e) => getComputedStyle(e).fontFamily === body.fontFamily),
      pulsante: st("button").fontSize,
      campi: [...document.querySelectorAll("input, textarea, select")].map((e) => parseFloat(getComputedStyle(e).fontSize) >= 16),
      grassetto: st("strong").fontWeight,
      interlinea: [parseFloat(body.lineHeight) / parseFloat(body.fontSize), parseFloat(st("h1").lineHeight) / parseFloat(st("h1").fontSize)].map((n) => +n.toFixed(2)),
    };
  });
  assert.deepEqual(s, {
    trama: true,
    passo: ["24px 24px", "12px 12px"],
    tocco: Array(4).fill("rgba(0, 0, 0, 0)"),
    azione: ["manipulation", "manipulation"],
    nascosto: [1, 1, "absolute", "hidden", "inset(50%)"],
    scorrimento: "none",
    adatta: "100%",
    famiglie: Array(4).fill(true),
    pulsante: "12px", // eredita dal contenitore
    campi: Array(3).fill(true),
    grassetto: "500",
    interlinea: [1.56, 1.56], // 28 su 18
  });
  await contesto.close();
});

// le tinte vengono dai token: cambiare i valori non tocca né il codice né le prove
const FORME = ["pastello", "vetro", "pieno", "scritta"];
const vociTinta = Object.keys(JSON.parse(leggi("tokens.json")).tinta).filter((k) => !k.startsWith("$"));
const TINTE = [...new Set(vociTinta.map((k) => k.slice(0, k.lastIndexOf("-"))))];

// colori calcolati di ogni classe e del suo token, nella pagina del campionario
const leggiTinte = (page) => page.evaluate(([tinte, forme]) => {
  const prova = document.body.appendChild(document.createElement("div"));
  const colore = (v) => { prova.style.backgroundColor = `var(${v})`; return getComputedStyle(prova).backgroundColor; };
  const out = {};
  for (const t of tinte) {
    prova.className = `tinta-${t}`;
    out[t] = {
      classe: Object.fromEntries(forme.map((f) => [f, colore(`--tinta-${f}`)])),
      token: Object.fromEntries(forme.map((f) => [f, colore(`--tinta-${t}-${f}`)])),
    };
  }
  prova.className = "";
  const fondi = { tela: colore("--tela"), superficie: colore("--superficie") };
  prova.remove();
  return { tinte: out, fondi };
}, [TINTE, FORME]);

// «rgb(…)» o «rgba(…)» → [r, g, b, alfa]
const rgba = (s) => {
  assert.match(s, /^rgba?\(/, "colore non letto");
  const [r, g, b, a = 1] = s.match(/[\d.]+/g).map(Number);
  return [r, g, b, a];
};
const sopra = (c, sotto) => [...[0, 1, 2].map((i) => c[i] * c[3] + sotto[i] * (1 - c[3])), 1];
const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((s, k, i) => {
  const v = c[i] / 255;
  return s + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
}, 0);
const contrasto = (a, b) => (Math.max(luce(a), luce(b)) + 0.05) / (Math.min(luce(a), luce(b)) + 0.05);

test("ogni tinta dei token ha le quattro forme, la sua classe e il suo posto nel campionario", async () => {
  assert.ok(TINTE.length >= 7);
  assert.deepEqual([...vociTinta].sort(), TINTE.flatMap((t) => FORME.map((f) => `${t}-${f}`)).sort());
  const { page, contesto } = await inBase();
  const { tinte } = await leggiTinte(page);
  for (const t of TINTE) {
    assert.deepEqual(tinte[t].classe, tinte[t].token, `.tinta-${t} non punta ai suoi token`);
    assert.ok(!Object.values(tinte[t].classe).includes("rgba(0, 0, 0, 0)"), `${t}: una forma manca`);
    // ciò che le celle mostrano davvero: tre sfondi e il colore della scritta
    const celle = await page.locator(`.cam-tinte tr.tinta-${t} td > span`).evaluateAll((el) => el.map((e, i) => getComputedStyle(e)[i === 3 ? "color" : "backgroundColor"]));
    assert.deepEqual(celle, FORME.map((f) => tinte[t].token[f]), `${t}: la griglia non mostra i suoi colori`);
  }
  await contesto.close();
});

test("la scritta di ogni tinta si legge: almeno 4,5:1", async () => {
  const { page, contesto } = await inBase();
  const { tinte, fondi } = await leggiTinte(page);
  const tela = rgba(fondi.tela);
  const bianco = rgba(fondi.superficie);
  const bassi = [];
  for (const t of TINTE) {
    const c = tinte[t].classe;
    const sfondi = { pastello: rgba(c.pastello), "vetro su tela": sopra(rgba(c.vetro), tela), "vetro su bianco": sopra(rgba(c.vetro), bianco), bianco };
    for (const [dove, sfondo] of Object.entries(sfondi)) {
      const r = contrasto(rgba(c.scritta), sfondo);
      if (!(r >= 4.5)) bassi.push(`${t}, ${dove}: ${r.toFixed(2)}`);
    }
  }
  assert.deepEqual(bassi, []);
  await contesto.close();
});

test("il vetro è trasparente, e con «trasparenza ridotta» diventa il pastello", async () => {
  const { page, contesto } = await inBase();
  const celle = () => page.locator(".cam-cella-vetro, .cam-vetrina .pill, .cam-vetrina .trow-ic, .cam-vetrina .messaggio")
    .evaluateAll((el) => el.map((e) => getComputedStyle(e).backgroundColor));
  const prima = await leggiTinte(page);
  for (const t of TINTE) assert.ok(rgba(prima.tinte[t].classe.vetro)[3] < 1, `${t}: il vetro non è trasparente`);
  assert.ok((await celle()).every((c) => rgba(c)[3] < 1));

  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  assert.ok(await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches));
  const dopo = await leggiTinte(page);
  for (const t of TINTE) assert.equal(dopo.tinte[t].classe.vetro, dopo.tinte[t].classe.pastello, `${t}: il vetro resta trasparente`);
  assert.ok((await celle()).every((c) => rgba(c)[3] === 1));
  await contesto.close();
});

test("caratteri: anche latin-ext arriva", async () => {
  const { page, contesto } = await inBase();
  const caricati = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").length);
  assert.equal(caricati, 2);
  await contesto.close();
});

test("dopo un tocco nessun anello, da tastiera sì", async () => {
  const { page, contesto } = await inBase();
  const stato = () => page.evaluate(() => {
    const el = document.activeElement;
    return { tag: el.tagName, anello: el !== document.body && getComputedStyle(el).outlineStyle !== "none" };
  });
  for (const sel of ["#fuoco a.link", "#fuoco button", "#fuoco input[type=checkbox]"]) {
    await page.locator(sel).tap();
    assert.equal((await stato()).anello, false, `${sel}: anello dopo il tocco`);
    await page.locator(sel).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    assert.deepEqual(await stato(), { tag: await page.locator(sel).evaluate((e) => e.tagName), anello: true }, `${sel}: niente anello da tastiera`);
  }
  await contesto.close();
});

test("«testo grande» ingrandisce corpi e interlinee, non le altezze; «compatta» alleggerisce i pesi e col dito non tocca le altezze", async () => {
  const leggiMisure = async (hash) => {
    const { page, contesto } = await inBase(390, hash);
    const m = await page.evaluate((ruoli) => ({
      ruoli: ruoli.map((r) => {
        const s = getComputedStyle(document.querySelector(`[data-ruolo="${r}"]`));
        return [parseFloat(s.fontSize), parseFloat(s.lineHeight)];
      }),
      pesi: ruoli.map((r) => +getComputedStyle(document.querySelector(`[data-ruolo="${r}"]`)).fontWeight),
      altezze: ["--campo-altezza", "--pulsante-altezza"].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v))
        .concat([...document.querySelectorAll("#fuoco button, #fuoco input[type=text]")].map((e) => e.getBoundingClientRect().height)),
    }), RUOLI);
    await contesto.close();
    return m;
  };
  const normale = await leggiMisure("");
  const grande = await leggiMisure("#grande");
  const compatta = await leggiMisure("#compatta");
  assert.deepEqual(normale.ruoli, [[15, 20], [16, 24], [18, 28], [20, 28], [24, 28], [30, 36], [36, 40]]);
  assert.deepEqual(grande.ruoli, [[17, 24], [19, 28], [21, 32], [23, 32], [29, 32], [35, 40], [42, 48]]);
  assert.deepEqual(grande.altezze, normale.altezze);
  assert.deepEqual(compatta.ruoli, [[14, 20], [15, 20], [16, 24], [18, 24], [20, 28], [30, 36], [36, 40]]);
  assert.deepEqual(compatta.altezze, normale.altezze); // col dito: le altezze compatte sono in compatta.test.js
  assert.deepEqual(normale.pesi, [400, 400, 400, 600, 600, 600, 500]);
  assert.deepEqual(grande.pesi, normale.pesi);
  const peso = require("../tokens.json").compatta;
  assert.deepEqual(compatta.pesi, ["didascalia", "secondario", "testo", "titolo-3", "titolo-2", "titolo-1"].map((r) => peso[`peso-${r}`]?.$value).concat(500));
});

test("«compatta»: campi a 16, e con «testo grande» vince il grande", async () => {
  const { page, contesto } = await inBase(1440, "#compatta");
  const corpi = () => page.evaluate((ruoli) => ruoli.map((r) => parseFloat(getComputedStyle(document.querySelector(`[data-ruolo="${r}"]`)).fontSize)), RUOLI);
  const campi = await page.evaluate(() => [...document.querySelectorAll("input, select, textarea")].map((e) => parseFloat(getComputedStyle(e).fontSize)));
  assert.ok(campi.length && campi.every((c) => c >= 16), `campi: ${campi}`);
  await page.evaluate(() => document.documentElement.classList.add("grande"));
  assert.deepEqual(await corpi(), [17, 19, 21, 23, 29, 35, 42]);
  await contesto.close();
});

test("un collegamento interno non spegne «testo grande»", async () => {
  const { page, contesto } = await inBase(390, "#grande");
  const grande = () => page.evaluate(() => [location.hash, document.documentElement.classList.contains("grande")]);
  // il mio ascoltatore viene dopo quello di quadro.js: quando ha contato, la classe è già decisa
  await page.evaluate(() => { window.cambi = 0; addEventListener("hashchange", () => window.cambi++); });
  await page.locator("#fuoco a.link").tap();
  await page.waitForFunction(() => window.cambi === 1, null, { timeout: 3000 });
  assert.deepEqual(await grande(), ["#fuoco", true]);
  await page.evaluate(() => { location.hash = "normale"; });
  await page.waitForFunction(() => !document.documentElement.classList.contains("grande"), null, { timeout: 3000 });
  await contesto.close();
});

test("il testo si seleziona, i comandi no", async () => {
  const { page, contesto } = await inBase(1440);
  const scelto = async (locator, opzioni) => {
    await page.evaluate(() => getSelection().removeAllRanges());
    await locator.dblclick(opzioni);
    return page.evaluate(() => getSelection().toString().trim());
  };
  assert.notEqual(await scelto(page.locator(".cam-selezionabile"), { position: { x: 20, y: 10 } }), ""); // sulla prima parola
  assert.equal(await scelto(page.locator("#fuoco button")), "");
  assert.equal(await scelto(page.locator("#fuoco label.cam-scelta")), "");
  await contesto.close();
});

const quadri = async (page) => Promise.all((await page.locator("iframe").all()).map(async (q) => {
  const dentro = await (await q.elementHandle()).contentFrame();
  const r = await q.boundingBox();
  return {
    largo: r.width,
    alto: r.height,
    // le pagine con data-schermo (finestre, menu, avvisi) stanno in un quadro fisso di 720
    schermo: await dentro.evaluate(() => "schermo" in document.querySelector("main").dataset),
    contenuto: await dentro.evaluate(() => {
      const main = document.querySelector("main");
      return "schermo" in main.dataset ? 720 : main.getBoundingClientRect().height;
    }),
    grande: await dentro.evaluate(() => document.documentElement.classList.contains("grande")),
    compatta: await dentro.evaluate(() => document.documentElement.classList.contains("compatta")),
  };
}));

for (const larghezza of [390, 1440]) {
  test(`indice a ${larghezza}: quadri di 390 e 900 px, alti quanto il contenuto o quanto uno schermo`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(INDICE), misure(larghezza));
    const q = await quadri(page);
    assert.deepEqual(q.map((x) => x.largo), PEZZI.flatMap(() => [390, 900]));
    const [a, b] = await Promise.all((await page.locator("iframe").all()).map((f) => f.boundingBox()));
    if (larghezza === 1440) assert.ok(a.y === b.y && b.x >= a.x + a.width, "a 1440 stanno affiancati");
    else assert.ok(b.y >= a.y + a.height && a.x === b.x, "senza posto stanno uno sotto l'altro");
    for (const x of q) assert.ok(Math.abs(x.alto - x.contenuto) <= 1, `alto ${x.alto}, contenuto ${x.contenuto}`);
    await contesto.close();
  });
}

test("il dito che parte da un quadro scorre la pagina", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(INDICE), misure(390));
  assert.equal(await page.evaluate(() => document.elementFromPoint(200, 700).tagName), "IFRAME");
  const cdp = await contesto.newCDPSession(page);
  const tocco = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 200, y }] });
  await tocco("touchStart", 700);
  for (let i = 1; i <= 15; i++) { await tocco("touchMove", 700 - i * 10); await page.waitForTimeout(16); }
  await tocco("touchEnd");
  await page.waitForFunction(() => scrollY > 50, null, { timeout: 3000 });
  await contesto.close();
});

test("l'interruttore «Testo grande» arriva ai quadri e torna indietro", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(INDICE), misure(390));
  const prima = await quadri(page);
  const passi = await page.evaluate(() => history.length);
  const aspetta = (si) => page.waitForTimeout(400).then(() => quadri(page)).then((q) => {
    assert.deepEqual(q.map((x) => x.grande), q.map(() => si));
    return q;
  });
  await page.getByLabel("Testo grande").check();
  const dopo = await aspetta(true);
  dopo.forEach((x, i) => assert.ok(x.schermo ? x.alto === prima[i].alto : x.alto > prima[i].alto, "il quadro non si è allungato"));
  for (const a of await page.locator(".cam-apri").all()) assert.match(await a.getAttribute("href"), /#grande$/);
  // un collegamento o un modulo dentro un quadro perde il #grande dell'indirizzo: la scelta resta
  const naviga = () => page.frames().find((f) => f.url().includes("menu.html")).evaluate(() => location.replace("menu.html?apri=esempio"));
  await naviga();
  await aspetta(true);
  await page.getByLabel("Testo grande").uncheck();
  const fine = await aspetta(false);
  fine.forEach((x, i) => assert.ok(Math.abs(x.alto - prima[i].alto) <= 1, "il quadro non è tornato com'era"));
  assert.equal(await page.evaluate(() => history.length), passi, "l'interruttore non deve aggiungere passi alla cronologia");
  await naviga();
  await aspetta(false);
  await contesto.close();
});

test("«Compatta» arriva ai quadri e spegne «Testo grande», e viceversa", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(INDICE), misure(1440));
  const grande = page.getByLabel("Testo grande"), compatta = page.getByLabel("Compatta");
  const stato = async (nome) => {
    await page.waitForTimeout(400);
    assert.deepEqual([await grande.isChecked(), await compatta.isChecked()], [nome === "grande", nome === "compatta"]);
    for (const q of await quadri(page)) assert.deepEqual([q.grande, q.compatta], [nome === "grande", nome === "compatta"]);
    assert.equal(await page.locator(".cam-apri").first().evaluate((a) => a.hash), nome && `#${nome}`);
  };
  await grande.check();
  await compatta.check();
  await stato("compatta");
  // come per «testo grande»: un collegamento dentro un quadro non la spegne
  await page.frames().find((f) => f.url().includes("menu.html")).evaluate(() => location.replace("menu.html?apri=esempio"));
  await stato("compatta");
  await grande.check();
  await stato("grande");
  await compatta.check();
  await compatta.uncheck();
  await stato("");
  await contesto.close();
});
