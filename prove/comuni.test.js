// Controlli che valgono per l'indice e per ogni pagina di campionario/pezzi: un pezzo nuovo entra da solo.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RADICE, LARGHEZZE, PEZZI, PAGINE, avvia, misure, apri, esamina } = require("./aiuto");

const CASI = [
  ...LARGHEZZE.map((w) => [`${w} px`, misure(w)]),
  ["zoom 200%", misure(720, { viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 })],
];

let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

// eseguita nella pagina: i testi sotto il corpo normale che hanno dietro i puntini (i veli li lasciano passare).
// Eccezione di DESIGN.md: la scritta dentro una tinta in vetro.
function suiPuntini() {
  const corpo = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--corpo-testo"));
  const opaco = (c) => c.startsWith("color(") ? !/\/\s*0?\./.test(c) && !/\/\s*0\)/.test(c) : !c.startsWith("rgba");
  const male = [];
  const giro = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (giro.nextNode()) {
    const el = giro.currentNode.parentElement;
    const testo = giro.currentNode.textContent.trim();
    if (!testo || !el.getClientRects().length || el.closest(".sr, script")) continue;
    if (parseFloat(getComputedStyle(el).fontSize) >= corpo) continue;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage.includes("radial-gradient")) { male.push(`${el.tagName.toLowerCase()}.${el.className} «${testo.slice(0, 30)}»`); break; }
      const tinta = [...e.classList].some((c) => c.startsWith("tinta-")) && s.backgroundColor !== "rgba(0, 0, 0, 0)";
      if (tinta || opaco(s.backgroundColor) || s.backdropFilter !== "none") break; // il vetro sfocato è un fondo liscio
    }
  }
  return { corpo, male };
}

// DESIGN.md, «Regole di lettura»: le coppie vere, cioè h1 con la frase sotto e h2 con la sua cam-nota (anche in cima alla scheda)
function coppie() {
  const stile = (el) => {
    const s = getComputedStyle(el);
    return { corpo: parseFloat(s.fontSize), peso: s.fontWeight, colore: s.color };
  };
  return [...document.querySelectorAll("main h1, main h2")].flatMap((h) => {
    const dopo = h.nextElementSibling;
    const sotto = h.tagName === "H1" ? dopo : [dopo, dopo?.firstElementChild].find((e) => e?.matches(".cam-nota"));
    return sotto?.matches("p") ? [{ titolo: h.textContent.trim(), h1: h.tagName === "H1", sopra: stile(h), sotto: stile(sotto) }] : [];
  });
}

// eseguita nella pagina: le righe vere di ogni paragrafo, lettera per lettera
function righeLunghe() {
  const lunghe = [];
  for (const p of document.querySelectorAll("p")) {
    if (!p.getClientRects().length || p.closest(".sr")) continue;
    let riga = "", y = null;
    const chiudi = () => { if (riga.trim().length > 66) lunghe.push(`${riga.trim().length}: ${riga.trim()}`); riga = ""; };
    const giro = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    while (giro.nextNode()) {
      const n = giro.currentNode;
      if (n.parentElement.closest(".sr")) continue;
      for (let i = 0; i < n.length; i++) {
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        const q = [...r.getClientRects()].at(-1);
        if (!q) continue;
        if (y !== null && q.top > y + q.height / 2) chiudi();
        y = q.top;
        riga += n.textContent[i];
      }
    }
    chiudi();
  }
  return lunghe;
}

// eseguita nella pagina: i testi che escono da un antenato che li taglia (chi scorre non taglia)
function tagliati() {
  const male = [];
  const giro = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  while (giro.nextNode()) {
    const el = giro.currentNode.parentElement;
    const testo = giro.currentNode.textContent.trim();
    // l'etichetta sopra una miniatura si ferma a due righe per disegno (prove/miniature.test.js)
    if (!testo || !el.checkVisibility() || el.closest(".sr, script, .miniatura>.pill")) continue;
    r.selectNodeContents(giro.currentNode);
    const q = r.getBoundingClientRect();
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      const b = e.getBoundingClientRect();
      const fuori = (/hidden|clip/.test(s.overflowX) && (q.left < b.left - 1 || q.right > b.right + 1))
        || (/hidden|clip/.test(s.overflowY) && (q.top < b.top - 1 || q.bottom > b.bottom + 1));
      if (fuori) { male.push(`${el.tagName.toLowerCase()}.${el.className} «${testo.slice(0, 30)}»`); break; }
      if (/auto|scroll/.test(s.overflowX + s.overflowY)) break;
    }
  }
  return male;
}

for (const pagina of PAGINE) {
  for (const hash of ["", "#grande"]) {
    test(`${pagina}${hash}: titolo e spiegazione si staccano`, async () => {
      const { page, contesto } = await apri(amb.browser, amb.url(pagina + hash), misure(390));
      const lista = await page.evaluate(coppie);
      assert.ok(lista.some((c) => c.h1), "manca la frase sotto il titolo della pagina");
      if (pagina.endsWith("base.html")) assert.ok(lista.length >= 5, "coppie non trovate");
      for (const { titolo, h1, sopra, sotto } of lista) {
        assert.ok(sopra.corpo / sotto.corpo >= 1.5, `${titolo}: ${sopra.corpo} su ${sotto.corpo}`);
        assert.notEqual(sopra.peso, sotto.peso, titolo);
        if (!h1) assert.notEqual(sopra.colore, sotto.colore, titolo);
      }
      await contesto.close();
    });

    test(`${pagina}${hash}: righe di al massimo 66 caratteri a 1440`, async () => {
      const { page, contesto } = await apri(amb.browser, amb.url(pagina + hash), misure(1440));
      assert.deepEqual(await page.evaluate(righeLunghe), []);
      await contesto.close();
    });
  }

  test(`${pagina}#grande: nessun elemento nasce col fuoco`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(pagina + "#grande"), misure(1440));
    assert.deepEqual(await page.evaluate(() => [document.querySelector(":target")?.outerHTML ?? null, document.activeElement.tagName]), [null, "BODY"]);
    await contesto.close();
  });

  for (const hash of ["", "#grande"]) {
    test(`${pagina}${hash}: nessun testo piccolo sui puntini`, async () => {
      const { page, contesto } = await apri(amb.browser, amb.url(pagina + hash), misure(390));
      const { corpo, male } = await page.evaluate(suiPuntini);
      assert.ok(corpo >= 18, "corpo del testo non letto");
      assert.deepEqual(male, []);
      await contesto.close();
    });
  }
  for (const [dove, opzioni] of CASI) {
    for (const hash of ["", "#grande"]) {
      test(`${pagina}${hash} a ${dove}`, async () => {
        const { page, contesto, errori } = await apri(amb.browser, amb.url(pagina + hash), opzioni);
        const r = await page.evaluate(esamina, opzioni.hasTouch);
        assert.deepEqual(errori, [], "errori o file mancanti");
        assert.equal(r.largo, opzioni.viewport.width, "la pagina scorre di lato");
        assert.ok(r.jost, "Jost non caricato");
        assert.ok(r.testi > 0);
        assert.deepEqual(r.contrasti, [], "contrasto basso");
        assert.deepEqual(r.piccoli, [], "bersagli sotto 44 px");
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains("grande")), hash === "#grande");
        await contesto.close();
      });
    }
  }

  // «compatta» è per il computer: basta la larghezza grande
  test(`${pagina}#compatta a 1440 px: niente di lato né tagliato`, async () => {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(pagina + "#compatta"), misure(1440));
    const r = await page.evaluate(esamina, false);
    assert.deepEqual(errori, [], "errori o file mancanti");
    assert.equal(r.largo, 1440, "la pagina scorre di lato");
    assert.deepEqual(r.contrasti, [], "contrasto basso");
    assert.deepEqual(await page.evaluate(tagliati), [], "testo tagliato");
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("compatta")), true);
    await contesto.close();
  });

  test(`${pagina}: con Tab si arriva a ogni comando, l'anello si vede e si esce`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(pagina), misure(1440));
    const comandi = await page.evaluate(() => {
      const lista = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')]
        // di un gruppo di radio Tab raggiunge una voce sola: quella scelta, o la prima
        .filter((el) => {
          if (!el.checkVisibility() || el.matches(":disabled, [role=tab][tabindex=\"-1\"]")) return false; // di un gruppo di linguette Tab raggiunge quella aperta
          if (el.type !== "radio" || !el.name) return true;
          const gruppo = [...document.querySelectorAll('input[type="radio"]')]
            .filter((r) => r.name === el.name && r.form === el.form && !r.matches(":disabled"));
          return el === (gruppo.find((r) => r.checked) ?? gruppo[0]);
        });
      lista.forEach((el, i) => { el.dataset.giro = i; });
      return lista.length;
    });
    const visti = new Set();
    let uscito = false;
    for (let i = 0; i < 2500 && !uscito; i++) { // solo un tetto contro i giri infiniti: l'indice ne chiede più di 1200
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => {
        const el = document.activeElement;
        if (el === document.body) return { fuori: true };
        // l'anello deve vedersi: su un input invisibile sta sulla voce accanto, in un campo con l'unità sulla scatola, di un'opzione o casella sull'etichetta, di una tabella sulla sua scheda, di un collegamento steso sulla riga, di una foto con la casella sulla foto, di un campo di parole sulla scatola
        const s = getComputedStyle(getComputedStyle(el).opacity === "0" ? el.nextElementSibling : el.closest(el.matches(".tab-w") ? ".card" : el.matches(".riga-link") ? ".drow, .srow" : el.matches(".opt>input, .casella>input") ? ".opt, .casella" : el.matches(".miniatura>input") ? ".miniatura" : el.matches(".parole>input") ? ".parole" : ".fld-u") ?? el);
        // l'opacità (anche di chi sta sopra) sbiadisce anche l'anello: col bianco dietro deve restare a 3:1
        let opacita = 1;
        for (let e = el; e; e = e.parentElement) opacita *= e === el && s.opacity === "0" ? 1 : Number(getComputedStyle(e).opacity);
        const n = s.outlineColor.match(/-?[\d.]+/g).map(Number);
        const alfa = (n[3] ?? 1) * (getComputedStyle(el).opacity === "0" ? 1 : opacita);
        const luce = n.slice(0, 3).reduce((t, v, i) => {
          const c = ((s.outlineColor.startsWith("color(") ? v * 255 : v) * alfa + 255 * (1 - alfa)) / 255;
          return t + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        }, 0);
        const sbiadito = opacita < 1 && getComputedStyle(el).opacity !== "0" && 1.05 / (luce + 0.05) < 3;
        return { radio: el.type === "radio", giro: el.dataset.giro, chi: el.outerHTML.slice(0, 80), anello: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2 && !sbiadito };
      });
      assert.ok(!f.radio || f.giro !== undefined, `secondo arrivo nello stesso gruppo: ${f.chi}`);
      if (f.giro !== undefined) { assert.ok(f.anello, `anello assente: ${f.chi}`); visti.add(f.giro); }
      uscito = f.fuori && visti.size === comandi;
    }
    assert.equal(visti.size, comandi, "comandi non raggiunti");
    assert.ok(uscito, "il fuoco non esce dalla pagina");
    await contesto.close();
  });

  test(`${pagina}: con «movimento ridotto» niente si sposta`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(pagina), misure(390, { reducedMotion: "reduce" }));
    const mossi = await page.evaluate(() => {
      const sposta = /^(all|transform|translate|scale|rotate|top|left|right|bottom|width|height|margin.*|inset.*)$/;
      const transizioni = [...document.querySelectorAll("*")].filter((el) => {
        const s = getComputedStyle(el);
        const durate = s.transitionDuration.split(", ");
        // sono elenchi («0s, 0.3s»): ogni proprietà con la sua durata
        return s.transitionProperty.split(", ").some((p, i) => sposta.test(p) && parseFloat(durate[i % durate.length]) > 0);
      }).map((el) => el.outerHTML.slice(0, 80));
      // restano le dissolvenze (sola opacità, una volta) e gli scatti istantanei: nessuno dei due si vede muovere
      const animazioni = document.getAnimations().filter((a) => {
        const { duration, iterations } = a.effect.getTiming();
        const cambia = a.effect.getKeyframes().flatMap(Object.keys).filter((k) => !["offset", "computedOffset", "easing", "composite"].includes(k));
        return iterations !== 1 || (duration > 1 && cambia.some((k) => k !== "opacity"));
      }).map((a) => a.animationName ?? a.transitionProperty ?? "script");
      return { animazioni, transizioni };
    });
    assert.deepEqual(mossi, { animazioni: [], transizioni: [] });
    await contesto.close();
  });

  test(`${pagina}: senza script il testo c'è e i quadri hanno altezza`, async () => {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(pagina), misure(390, { javaScriptEnabled: false }));
    assert.deepEqual(errori, []);
    assert.ok((await page.locator("main").innerText()).length > 100);
    for (const quadro of await page.locator("iframe").all()) {
      assert.ok((await quadro.boundingBox()).height >= 400);
      const dentro = await (await quadro.elementHandle()).contentFrame();
      assert.ok((await dentro.locator("main").innerText()).length > 100);
    }
    assert.equal(await page.locator("#testo-grande:visible, #misura-compatta:visible").count(), 0, "senza script gli interruttori non devono comparire");
    await contesto.close();
  });
}

// Le pagine dei pezzi (non la Base) hanno tutte la stessa forma, col codice da copiare fatto di classi vere.
const SEZIONI = ["Esempi", "Quando usarlo", "Le parti", "Codice", "Tastiera e lettori di schermo"];
const LIBRERIA = fs.readFileSync(path.join(RADICE, "pindot/pindot.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

for (const pagina of PEZZI.filter((p) => !p.endsWith("/base.html"))) {
  test(`${pagina}: le sei sezioni nell'ordine e il codice usa classi della libreria`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(pagina), misure(390));
    const r = await page.evaluate(() => ({
      testa: [...document.querySelectorAll("main > :first-child > *")].map((e) => e.tagName),
      sezioni: [...document.querySelectorAll("main > section")].map((s) => s.querySelector("h2")?.textContent.trim()),
      quandoNo: [...document.querySelectorAll("main > section:nth-of-type(2) h3")].map((h) => h.textContent.trim()),
      elenchi: document.querySelectorAll("main > section:nth-of-type(2) ul").length,
      codice: document.querySelector("main > section pre.cam-codice code")?.textContent ?? "",
    }));
    assert.deepEqual(r.testa.slice(0, 2), ["H1", "P"]);
    assert.deepEqual(r.sezioni, SEZIONI);
    assert.deepEqual([r.quandoNo, r.elenchi], [["Quando no"], 2]);
    const classi = [...new Set([...r.codice.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean)))];
    assert.ok(classi.length, "nel codice da copiare non c'è nessuna classe");
    assert.deepEqual(classi.filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(LIBRERIA)), [], "classi che pindot.css non ha");
    await contesto.close();
  });
}

// Il «Codice» si copia così com'è: incollato in una pagina vuota deve stare in piedi.
for (const pagina of PEZZI.filter((p) => !p.endsWith("/base.html"))) {
  test(`${pagina}: il codice incollato in una pagina vuota ha id unici, nomi per ogni comando e campo, nessun errore`, async () => {
    const fonte = await apri(amb.browser, amb.url(pagina), misure(390));
    const codice = (await fonte.page.locator("main pre.cam-codice code").allTextContents()).join("\n");
    await fonte.contesto.close();
    const contesto = await amb.browser.newContext(misure(390));
    const page = await contesto.newPage();
    const errori = [];
    page.on("console", (m) => { if (m.type() === "error") errori.push(m.text()); });
    page.on("pageerror", (e) => errori.push(e.message));
    page.on("response", (r) => { if (r.status() >= 400) errori.push(`${r.status()} ${r.url()}`); });
    const url = amb.url("incollato"); // alla radice: nel codice i percorsi sono «pindot/…», come in un'app
    await page.route(url, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="it"><head><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="pindot/tema.css"><link rel="stylesheet" href="pindot/pindot.css"><script src="pindot/pindot.js" defer></script><title>Codice incollato</title></head><body>\n${codice}\n</body></html>` }));
    await page.goto(url);
    await page.waitForTimeout(100);
    const doppi = await page.evaluate(() => [...document.querySelectorAll("[id]")].map((e) => e.id).filter((id, i, tutti) => tutti.indexOf(id) !== i));
    assert.deepEqual(doppi, [], "id doppi");
    const cdp = await contesto.newCDPSession(page);
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "a[href], [role=link], [role=button], button, input:not([type=hidden]), select, textarea, summary" });
    assert.ok(nodeIds.length || !/<(a|button|input|select|textarea)\b/.test(codice), "comandi non trovati");
    const muti = [];
    for (const nodeId of nodeIds) {
      const { nodes: [n] } = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
      if (!n.ignored && !n.name?.value?.trim()) muti.push((await cdp.send("DOM.getOuterHTML", { nodeId })).outerHTML.slice(0, 100));
    }
    assert.deepEqual(muti, [], "senza nome");
    assert.deepEqual(errori, [], "errori in console");
    await contesto.close();
  });
}

// Con i colori forzati (contrasto elevato di Windows) fondi e ombre spariscono: comandi, campi e schede hanno un bordo.
for (const pagina of PEZZI.filter((p) => !p.endsWith("/base.html"))) {
  test(`${pagina}: colori forzati, ogni comando, campo e scheda ha il suo contorno`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(pagina), misure(1440, { forcedColors: "active" }));
    const male = await page.evaluate(() => {
      const grigio = document.body.appendChild(document.createElement("i"));
      grigio.style.color = "GrayText";
      const spento = getComputedStyle(grigio).color;
      grigio.remove();
      const chi = (e) => e.outerHTML.slice(0, 80);
      const sottili = (selettore, minimo) => [...document.querySelectorAll(selettore)].filter((e) => {
        const s = getComputedStyle(e);
        return e.getClientRects().length && ["Top", "Right", "Bottom", "Left"].some((l) => s[`border${l}Style`] === "none" || parseFloat(s[`border${l}Width`]) < minimo);
      }).map(chi);
      return [
        ...sottili(".btn, .inp:not(.fld-u > .inp, .parole > .inp), .fld-u, .parole, .err.blocco, .card, .scheda, .empty:not(.tab .empty), .sezione:not(.card *, .piana), progress, .bar-l, .bar-home, .acts, .choice, .chips :is(label, a) > span", 1),
        ...sottili('.inp[aria-invalid="true"]:not(.fld-u > .inp, .parole > .inp), .fld-u:has(> [aria-invalid="true"]), .parole:has(> [aria-invalid="true"])', 2),
        ...[...document.querySelectorAll(".choice input:disabled + span, .chips input:disabled + span")].filter((e) => getComputedStyle(e).color !== spento).map(chi),
      ];
    });
    assert.deepEqual(male, []);
    await contesto.close();
  });
}
