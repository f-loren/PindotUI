// Sezione che si apre: misure, freccia, apri e chiudi da tocco e tastiera, una sola con name, angoli e fili nella card,
// testi lunghi, elenco degli errori, senza script, elementi nati dopo, movimento ridotto, colori forzati.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/sezione.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const freccia = '<svg class="ic ic-media chev" aria-hidden="true"><use href="../../pindot/icone.svg#chevron-down"/></svg>';
const sez = (id, titolo, altro = "") => `<details class="sezione" id="${id}" ${altro}><summary>${titolo} ${freccia}</summary><div class="sezione-c"><p>Contenuto <a href="#x">${id}</a></p></div></details>`;
const BANCO = `<div class="modulo">${sez("sola", "Da sola")}
  <div class="card" id="card">${sez("a", "Orari", 'name="g"')}${sez("b", "<h3>Indirizzo</h3> <small>12</small>", 'name="g"')}
    <a class="trow" id="riga" href="#x"><span class="trow-tx">Riga</span></a>${sez("c", "Note")}</div></div>`;

async function banco(opzioni = misure(1440), html = BANCO) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, html);
  return r;
}
// le parole andate a capo a metà, in un nodo di testo
const spezzate = (page, sel) => page.locator(sel).evaluateAll((l) => l.flatMap((e) => [...e.firstChild.textContent.matchAll(/\S+/g)].filter((m) => {
  const r = document.createRange();
  r.setStart(e.firstChild, m.index);
  r.setEnd(e.firstChild, m.index + m[0].length);
  return r.getClientRects().length > 1;
}).map((m) => m[0])));
const stile = (page, sel, ...p) => page.locator(sel).evaluate((e, p) => p.map((n) => getComputedStyle(e)[n]), p);
// un attimo: il tasto Spazio apre al rilascio
const aperte = async (page) => {
  await page.waitForTimeout(50);
  return page.evaluate(() => [...document.querySelectorAll("details")].filter((d) => d.open).map((d) => d.id));
};
// la freccia gira davvero: l'angolo dalla matrice, a transizione finita
const giro = async (page, id) => {
  await page.waitForTimeout(250);
  return page.locator(`#${id} .chev`).evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.abs(Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI)); });
};

test("il titolo è alto 56 px o più, senza il triangolo del browser; la freccia sta a destra al centro", async () => {
  for (const w of [360, 1440]) {
    const { page, contesto } = await banco(misure(w));
    for (const id of ["sola", "a", "b", "c"]) {
      const r = await page.locator(`#${id} > summary`).evaluate((s) => {
        const q = s.getBoundingClientRect(), f = s.querySelector(".chev").getBoundingClientRect();
        return { alto: q.height, destra: q.right - f.right, centro: (f.top + f.bottom - q.top - q.bottom) / 2, lato: f.width, marker: getComputedStyle(s).listStyleType, display: getComputedStyle(s).display };
      });
      assert.ok(r.alto >= 56, `${id}: ${r.alto}`);
      assert.ok(Math.abs(r.centro) <= 1, `${id}: freccia fuori centro di ${r.centro}`);
      assert.equal(r.destra, w < 520 ? 16 : 20, id);
      assert.deepEqual([r.lato, r.marker, r.display], [20, "none", "flex"], id);
    }
    await contesto.close();
  }
  const { readFileSync } = require("node:fs"); // Safari: qui non c'è, si controlla la regola
  assert.match(readFileSync(require("node:path").join(__dirname, "../pindot/pindot.css"), "utf8"), /\.sezione>summary::-webkit-details-marker\{display:none\}/);
});

test("col tocco e da tastiera si apre e si chiude, la freccia si gira", async () => {
  const { page, contesto } = await banco(misure(390));
  assert.equal(await giro(page, "sola"), 0);
  await page.locator("#sola > summary").tap();
  assert.deepEqual(await aperte(page), ["sola"]);
  assert.equal(await giro(page, "sola"), 180);
  assert.ok(await page.getByRole("link", { name: "sola" }).isVisible());
  await page.locator("#sola > summary").tap();
  assert.deepEqual(await aperte(page), []);
  await page.locator("#sola > summary").focus();
  await page.keyboard.press("Enter");
  assert.deepEqual(await aperte(page), ["sola"]);
  await page.keyboard.press("Space");
  assert.deepEqual(await aperte(page), []);
  await page.keyboard.press("Tab"); // chiusa: il contenuto si salta
  assert.equal(await page.evaluate(() => document.activeElement.closest("details").id), "a");
  await contesto.close();
});

test("con lo stesso name una sola aperta; le altre restano indipendenti", async () => {
  const { page, contesto } = await banco();
  for (const id of ["a", "sola", "b"]) await page.locator(`#${id} > summary`).click();
  assert.deepEqual(await aperte(page), ["sola", "b"]);
  await contesto.close();
});

test("superficie propria da sola; in card righe con un filo, angoli solo in cima e in fondo, anello dentro", async () => {
  const { page, contesto } = await banco();
  const [fondo, ombra, angolo] = await stile(page, "#sola", "backgroundColor", "boxShadow", "borderTopLeftRadius");
  assert.deepEqual([fondo, angolo], ["rgb(255, 255, 255)", "20px"]);
  assert.notEqual(ombra, "none");
  const angoli = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius"];
  for (const [id, attesi] of [["a", ["20px", "20px", "0px", "0px"]], ["b", ["0px", "0px", "0px", "0px"]], ["c", ["0px", "0px", "20px", "20px"]]]) {
    assert.deepEqual(await stile(page, `#${id} > summary`, ...angoli), attesi, id);
    assert.equal((await stile(page, `#${id}`, "boxShadow"))[0], "none", id);
  }
  assert.deepEqual(await stile(page, "#b", "borderTopLeftRadius", "borderTopRightRadius"), ["0px", "0px"], "il filo resta dritto");
  assert.deepEqual(await Promise.all(["#a", "#b", "#riga", "#c"].map(async (s) => (await stile(page, s, "borderTopWidth"))[0])), ["0px", "1px", "1px", "1px"]);
  // aperta: il titolo non arrotonda in basso, a metà superficie
  await page.locator("#c > summary").click();
  assert.deepEqual(await stile(page, "#c > summary", "borderBottomLeftRadius", "borderBottomRightRadius"), ["0px", "0px"]);
  for (const id of ["sola", "a", "c"]) {
    await page.locator(`#${id} > summary`).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    assert.deepEqual(await stile(page, `#${id} > summary`, "outlineStyle", "outlineWidth", "outlineOffset"), ["solid", "3px", "-4px"], id);
  }
  await contesto.close();
});

test("titolo in h2 o h3: stesso aspetto; il conto è secondario, grigio, a destra", async () => {
  const { page, contesto } = await banco();
  const scritta = ["fontSize", "fontWeight", "lineHeight"];
  assert.deepEqual(await stile(page, "#b h3", ...scritta), await stile(page, "#a > summary", ...scritta));
  assert.deepEqual(await stile(page, "#b small", "fontSize", "fontWeight", "color"), ["16px", "400", "rgb(69, 68, 63)"]);
  const [conto, chev] = await Promise.all(["#b small", "#b .chev"].map((s) => page.locator(s).boundingBox()));
  assert.ok(Math.abs(chev.x - conto.x - conto.width - 12) <= 1, "il conto sta accanto alla freccia");
  await contesto.close();
});

test("testi lunghi: la freccia non si schiaccia, niente esce; il conto scende sotto e non spezza il titolo né un numero", async () => {
  const lungo = "Precipitevolissimevolmente".repeat(4);
  const html = `<div class="modulo"><div class="card">${sez("p", `${lungo} <small>1.284.567.890</small>`)}${sez("f", "Rinnovo dell’iscrizione annuale al coordinamento interprovinciale <small>" + lungo + "</small>")}${sez("h", `<h2>${lungo}</h2>`)}${sez("z", "A <small>0</small>")}</div></div>`;
  for (const [w, hash] of [[360, false], [360, true], [1440, false]]) {
    const { page, contesto } = await banco(misure(w), html);
    if (hash) await page.evaluate(() => document.documentElement.classList.add("grande"));
    const male = await page.evaluate(() => [...document.querySelectorAll("summary")].flatMap((s) => {
      const q = s.getBoundingClientRect(), f = s.querySelector(".chev").getBoundingClientRect(), n = s.querySelector("small");
      const esce = s.scrollWidth > s.clientWidth || f.width < 20 || f.right > q.right || document.documentElement.scrollWidth > innerWidth;
      const spezzato = n && /^[\d.]+$/.test(n.textContent) && n.getBoundingClientRect().height > 40;
      return esce || spezzato ? [s.parentElement.id] : [];
    }));
    assert.deepEqual(male, [], `${w}`);
    // le parole intere del titolo restano intere, anche con uno stato lungo accanto
    assert.deepEqual(await spezzate(page, "#f > summary"), [], `${w} ${hash}`);
    await contesto.close();
  }
});

test("il contenuto parte allineato al titolo", async () => {
  for (const [w, margine] of [[360, 16], [1440, 20]]) {
    const { page, contesto } = await banco(misure(w));
    for (const id of ["sola", "b"]) {
      await page.locator(`#${id} > summary`).click();
      const [titolo, testo] = await Promise.all([`#${id}`, `#${id} p`].map((s) => page.locator(s).boundingBox()));
      assert.equal(testo.x - titolo.x, margine, `${w} ${id}`);
    }
    await contesto.close();
  }
});

test("nel contenuto le parole restano intere (una tabella larga scorre) e una parola lunghissima non esce", async () => {
  const riga = ["Rimborso spese viaggio", "Amministrazione", "1.284,00", "1.284.567,00"].map((t) => `<td>${t}</td>`).join("");
  const tab = `<div style="overflow-x:auto"><table><tr>${riga}</tr></table></div>`;
  const lungo = "amministrazione.coordinamento.interprovinciale@associazione-di-volontariato.example";
  const dentro = (id, c) => `<details class="sezione" id="${id}" open><summary>T ${freccia}</summary><div class="sezione-c">${c}</div></details>`;
  const { page, contesto } = await banco(misure(360), `<div class="modulo">${dentro("s", `<p>${lungo}</p>`)}<div class="card">${dentro("t", tab)}${dentro("p", `<p>${lungo}</p>`)}</div></div>`);
  assert.deepEqual(await spezzate(page, "#t td"), []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.deepEqual(await page.locator("p").evaluateAll((l) => l.map((e) => e.getBoundingClientRect().right <= 360 && e.scrollWidth <= e.clientWidth)), [true, true]);
  await contesto.close();
  // in griglia, in un fieldset e in una riga flex la parola lunghissima non allarga la pagina
  for (const [dove, html] of [["griglia", `<div style="display:grid">${dentro("g", `<p>${lungo}</p>`)}</div>`], ["griglia con tabella", `<div style="display:grid">${dentro("g", tab)}</div>`],
    ["fieldset", `<fieldset>${dentro("g", `<p>${lungo}</p>`)}</fieldset>`], ["riga flex", dentro("g", `<div style="display:flex"><span>${lungo}</span></div>`)]]) {
    const caso = await banco(misure(360), html);
    assert.equal(await caso.page.evaluate(() => document.documentElement.scrollWidth), 360, dove);
    await caso.contesto.close();
  }
  const due = await banco(misure(1440), `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;width:560px">${dentro("a", `<p>${lungo}</p>`)}${dentro("b", "<p>Due</p>")}</div>`);
  assert.deepEqual(await due.page.locator("details").evaluateAll((l) => l.map((e) => e.getBoundingClientRect().width)), [272, 272]);
  await due.contesto.close();
});

test("card: niente filo sopra la prima riga che si vede, anche dopo una nascosta o un elenco degli errori vuoto", async () => {
  const riga = (id, altro = "") => `<div class="drow" id="${id}" ${altro}><span class="drow-t">Testo</span></div>`;
  const carta = (c) => `<div class="card">${c}</div>`;
  const modulo = (c) => carta(`<form data-errori><div class="err blocco"></div>${c}</form>`);
  const { page, contesto } = await banco(misure(390), `<div class="modulo">${carta(sez("h", "No", "hidden") + riga("r1"))}${carta(sez("i", "No", "hidden") + sez("s1", "Sì"))}${modulo(sez("s2", "Sì"))}${modulo(sez("s3", "Sì") + riga("r3"))}
    ${carta(riga("x") + sez("j", "No", "hidden") + riga("r4"))}${modulo(riga("y") + sez("s5", "Sì"))}</div>`);
  const fili = async (...ids) => Promise.all(ids.map(async (id) => (await stile(page, `#${id}`, "borderTopWidth"))[0]));
  assert.deepEqual(await fili("r1", "s1", "s2", "s3"), ["0px", "0px", "0px", "0px"]);
  assert.deepEqual(await fili("r3", "r4", "s5"), ["1px", "1px", "1px"], "fra due righe che si vedono resta");
  // e la prima che si vede prende l'angolo della scheda, se no l'anello del fuoco viene tagliato
  const angoli = (...sel) => Promise.all(sel.map(async (x) => (await stile(page, x, "borderTopLeftRadius"))[0]));
  assert.deepEqual(await angoli("#r1", "#s1 > summary", "#s2 > summary", "#s3 > summary"), ["20px", "20px", "20px", "20px"]);
  assert.deepEqual(await angoli("#r3", "#r4", "#s5 > summary"), ["0px", "0px", "0px"]);
  await page.evaluate(() => document.querySelectorAll(".card > .drow, .card > form > .drow, .card > .sezione, .card > form > .sezione").forEach((x) => x.remove()));
  await page.evaluate(() => { document.querySelector(".modulo").innerHTML = '<div class="card"><form data-errori><div class="err blocco"></div><button type="button" class="trow" id="t1">Uno</button><button type="button" class="trow" id="t2">Due</button><div class="err blocco"></div></form></div>'; });
  assert.deepEqual(await angoli("#t1", "#t2"), ["20px", "0px"]);
  assert.deepEqual(await Promise.all(["#t1", "#t2"].map(async (x) => (await stile(page, x, "borderBottomLeftRadius"))[0])), ["0px", "20px"], "e l'ultima");
  await contesto.close();
});

test("card > form: l'elenco degli errori sta dentro la scheda con tutto il suo anello", async () => {
  for (const [w, lato] of [[360, 16], [1440, 20]]) {
    const html = `<div class="modulo"><div class="card"><form data-errori>
      <details class="sezione" open><summary>Dati ${freccia}</summary><div class="sezione-c"><input class="inp" id="n" aria-label="Nome" required></div></details>
      <div class="drow"><span class="drow-b"><button class="btn">Salva</button></span></div></form></div></div>`;
    const { page, contesto } = await banco(misure(w), html);
    await page.locator("#n").press("Enter");
    await page.locator(".err.blocco").waitFor();
    const [scheda, blocco] = await Promise.all([".card", ".err.blocco"].map((s) => page.locator(s).boundingBox()));
    assert.deepEqual([blocco.x - scheda.x, blocco.y - scheda.y, scheda.x + scheda.width - blocco.x - blocco.width], [lato, 16, lato], `${w}`);
    assert.deepEqual(await stile(page, ".err.blocco", "borderTopLeftRadius", "borderBottomLeftRadius"), ["12px", "12px"], "l’angolo è il suo, non quello della scheda");
    await contesto.close();
  }
});

test("card > form: le sezioni sono righe come nella card, anche con un campo nascosto in testa", async () => {
  const html = `<div class="modulo"><div class="card"><form><input type="hidden" name="k">${sez("a", "Uno")}${sez("b", "Due")}<div class="drow" id="d"><span class="drow-t">Testo</span></div></form></div>
    <div class="card"><form>${sez("c", "Tre")}</form></div></div>`;
  const angoli = ["borderTopLeftRadius", "borderBottomLeftRadius"];
  const { page, contesto } = await banco(misure(390), html);
  for (const id of ["a", "b", "c"]) assert.equal((await stile(page, `#${id}`, "boxShadow"))[0], "none", id);
  assert.deepEqual(await Promise.all(["#a", "#b", "#d", "#c"].map(async (s) => (await stile(page, s, "borderTopWidth"))[0])), ["0px", "1px", "1px", "0px"]);
  assert.deepEqual(await stile(page, "#a > summary", ...angoli), ["20px", "0px"]);
  assert.deepEqual(await stile(page, "#b > summary", ...angoli), ["0px", "0px"]);
  assert.deepEqual(await stile(page, "#c > summary", ...angoli), ["20px", "20px"]);
  await page.locator("#c > summary").tap();
  assert.deepEqual(await stile(page, "#c > summary", ...angoli), ["20px", "0px"], "aperta");
  await contesto.close();
  const forzati = await banco(misure(390, { forcedColors: "active" }), html);
  assert.deepEqual(await stile(forzati.page, "#b", "borderLeftWidth", "borderTopWidth"), ["0px", "1px"]);
  await forzati.contesto.close();
});

test("con lo stesso name, toccando il titolo dopo una sezione lunga il titolo resta sullo schermo", async () => {
  const righe = (n) => "<p>Voce</p>".repeat(n);
  const lunga = (id, n, altro = "") => `<details class="sezione" id="${id}" name="k" ${altro}><summary>${id} ${freccia}</summary><div class="sezione-c">${righe(n)}</div></details>`;
  const html = `<div class="card">${lunga("prima", 60, "open")}${lunga("seconda", 10)}</div>${righe(60)}`;
  for (const [w, come] of [[390, "tap"], [1440, "click"], [1440, "Enter"]]) {
    const { page, contesto } = await banco(misure(w), html);
    const titolo = page.locator("#seconda > summary");
    await titolo.evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 400));
    if (come === "Enter") { await titolo.focus(); await page.keyboard.press("Enter"); } else await titolo[come]();
    await page.waitForTimeout(100);
    assert.deepEqual(await aperte(page), ["seconda"]);
    const r = await titolo.boundingBox();
    assert.ok(r.y >= -1 && r.y + r.height <= 844, `${w} ${come}: ${r.y}`);
    await contesto.close();
  }
});

test("l'elenco degli errori apre la sezione che contiene il campo e ci porta il fuoco", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390));
  const campo = page.locator("#sz-cf");
  await page.getByText("Dati per la ricevuta").tap(); // si chiude: l'elenco deve riaprirla
  assert.equal(await campo.isVisible(), false);
  await page.getByRole("button", { name: "Salva" }).tap();
  const collegamento = page.locator(".err.blocco a");
  await collegamento.waitFor();
  await collegamento.tap();
  assert.equal(await campo.evaluate((e) => e.closest("details").open && e === document.activeElement), true);
  await contesto.close();
});

test("senza script si apre, si chiude, e name fa la sua parte", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  const gruppo = page.locator('details[name="sede"]');
  const stato = () => gruppo.evaluateAll((l) => l.map((d) => d.open));
  assert.deepEqual(await stato(), [true, false, false]);
  await gruppo.nth(2).locator("summary").tap();
  assert.deepEqual(await stato(), [false, false, true]);
  await gruppo.nth(2).locator("summary").tap();
  assert.deepEqual(await stato(), [false, false, false]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("col mouse sopra il titolo si scurisce appena, al dito no; premuto è velo", async () => {
  for (const w of [1440, 390]) {
    const { page, contesto } = await banco(misure(w));
    await page.locator("#a > summary").hover();
    await page.waitForTimeout(250);
    assert.equal((await stile(page, "#a > summary", "backgroundColor"))[0] !== "rgba(0, 0, 0, 0)", w > 760, `${w}`);
    await page.mouse.down();
    assert.equal((await stile(page, "#a > summary", "backgroundColor"))[0], "rgb(239, 237, 231)", `${w}`);
    await page.mouse.up();
    await contesto.close();
  }
});

test("movimento: freccia in durata rapida e contenuto in dissolvenza; con «movimento ridotto» la freccia scatta", async () => {
  for (const [ridotto, freccia] of [["no-preference", "0.16s"], ["reduce", "0s"]]) {
    const { page, contesto } = await banco(misure(1440, { reducedMotion: ridotto }));
    assert.equal((await stile(page, "#sola .chev", "transitionDuration"))[0], freccia, ridotto);
    await page.locator("#sola > summary").click();
    const animazioni = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName).map((a) => [a.animationName, a.effect.getTiming().duration]));
    assert.deepEqual(animazioni, [["appare", 160]], ridotto);
    await contesto.close();
  }
});

test("colori forzati: la sezione da sola ha il contorno, le righe il filo, la freccia il colore del testo", async () => {
  const { page, contesto } = await banco(misure(1440, { forcedColors: "active" }));
  assert.deepEqual(await stile(page, "#sola", "borderTopStyle", "borderTopWidth", "borderLeftWidth"), ["solid", "1px", "1px"]);
  assert.deepEqual(await stile(page, "#a", "borderLeftWidth", "borderTopWidth"), ["0px", "0px"]);
  assert.deepEqual(await stile(page, "#b", "borderLeftWidth", "borderTopWidth"), ["0px", "1px"]);
  assert.equal(await page.locator("#sola .chev").evaluate((e) => getComputedStyle(e).stroke === getComputedStyle(e).color), true);
  await contesto.close();
});
