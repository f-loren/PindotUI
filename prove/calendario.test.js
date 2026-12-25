// Calendario del mese: nomi della tabella, misure al dito, segni di oggi e delle date, elenco, data-stessa, colori forzati.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/calendario.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

// un mese: «vuoti» celle prima del giorno 1, oggi e i giorni con date come li scrive un'app
function mese({ giorni = 31, vuoti = 1, oggi = 14, date = [4, 14, 19], nome = "Dicembre 2026", id = "m" } = {}) {
  const giorno = (g) => {
    const classi = ["cal-d", g < oggi && "pass", g === oggi && "oggi", date.includes(g) && "ev"].filter(Boolean).join(" ");
    const corrente = g === oggi ? ' aria-current="date"' : "";
    return date.includes(g) ? `<td class="${classi}"><a href="#g${g}" aria-label="${g} dicembre, 1 data"${corrente}><span>${g}</span></a></td>` : `<td class="${classi}"${corrente}><span>${g}</span></td>`;
  };
  const celle = [...Array(vuoti).fill("<td></td>"), ...Array.from({ length: giorni }, (_, i) => giorno(i + 1))];
  while (celle.length % 7) celle.push("<td></td>");
  const righe = [];
  for (let i = 0; i < celle.length; i += 7) righe.push(`<tr>${celle.slice(i, i + 7).join("")}</tr>`);
  const testa = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"]
    .map((n) => `<th class="wd" scope="col"><span aria-hidden="true">${n[0].toUpperCase()}</span><span class="sr">${n}</span></th>`).join("");
  return `<div class="cal"><div class="cal-h"><h2 id="${id}">${nome}</h2><div class="cal-nav" data-stessa><a class="btn" href="?">Oggi</a><div class="cal-nav-g">
    <a class="btn ib" href="?mese=11" aria-label="Mese precedente">‹</a><a class="btn ib" href="?mese=1" aria-label="Mese successivo">›</a></div></div></div>
    <table class="cal-g" aria-labelledby="${id}"><thead><tr>${testa}</tr></thead><tbody>${righe.join("")}</tbody></table>
    <ul class="cal-l"><li><span class="q">lun 14</span><span><strong><a href="#uno">A</a></strong><span>18:30</span></span></li>
    <li><span class="q">mer 16</span><span><strong><a href="#due">Rinnovo dell’iscrizione annuale al coordinamento interprovinciale</a></strong></span></li></ul>
    <div class="cal-sc"><a href="#tutte">Tutte le date</a></div></div>`;
}

// il calendario da solo in una pagina d'app, con 16 px ai lati, scritto dopo il caricamento (elementi nati dopo)
async function banco(opzioni = misure(1440), html = mese(), hash = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + hash), opzioni);
  await r.page.evaluate((html) => { document.body.innerHTML = `<div id="banco" style="padding:0 16px">${html}</div>`; }, html);
  return r;
}
const stile = (page, sel, prop, pseudo) => page.locator(sel).first().evaluate((e, [p, q]) => getComputedStyle(e, q)[p], [prop, pseudo || null]);
const inchiostro = "rgb(28, 27, 25)", grigio = "rgb(69, 68, 63)", velo = "rgb(239, 237, 231)", sopra = "rgb(58, 58, 60)", rosso = "rgb(255, 59, 48)";

test("la griglia è una tabella col nome del mese, i giorni per intero e i nomi dei giorni con date", async () => {
  const { page, contesto } = await banco();
  const albero = await page.locator(".cal-g").ariaSnapshot();
  assert.match(albero, /^- table "Dicembre 2026"/);
  for (const n of ["lunedì", "mercoledì", "domenica"]) assert.match(albero, new RegExp(`columnheader "${n}"`));
  assert.match(albero, /link "14 dicembre, 1 data"/);
  assert.equal(await page.locator(".cal-g").getByRole("link").count(), 3, "solo i giorni con date si toccano");
  assert.equal(await page.locator('.cal-g [aria-current="date"]').count(), 1);
  await contesto.close();
});

test("oggi è un tondo inchiostro con la scritta bianca; il pallino è rosso, anche su oggi; i passati sono grigi", async () => {
  const { page, contesto } = await banco();
  assert.equal(await stile(page, ".cal-d.oggi a>span", "backgroundColor"), inchiostro);
  assert.equal(await stile(page, ".cal-d.oggi a>span", "color"), "rgb(255, 255, 255)");
  assert.equal(await stile(page, ".cal-d.oggi", "backgroundColor", "::after"), rosso);
  assert.equal(await stile(page, ".cal-d.pass>span", "color"), grigio);
  assert.equal(await stile(page, ".cal-d.pass a>span", "color"), grigio);
  await page.evaluate((html) => { document.body.innerHTML = html; }, mese({ date: [4, 19] }));
  assert.equal(await stile(page, ".cal-d.oggi>span", "backgroundColor"), inchiostro, "oggi senza date");
  assert.equal(await stile(page, ".cal-d.oggi>span", "color"), "rgb(255, 255, 255)");
  await contesto.close();
});

test("il pallino è della sua cifra: dentro la casella, a meno di metà strada dal tondo o dalla cifra sotto", async () => {
  for (const w of [1440, 390, 195]) {
    for (const hash of ["", "#grande"]) {
      // l'1 ha una data e l'8, subito sotto, è oggi senza date; il 15 ha una data e oggi
      const { page, contesto } = await banco(misure(w), mese({ giorni: 30, vuoti: 2, oggi: 8, date: [1, 15] }), hash);
      const r = await page.locator(".cal-d.ev").first().evaluate((td) => {
        const p = getComputedStyle(td, "::after"), c = td.getBoundingClientRect(), sotto = td.parentNode.nextElementSibling.children[td.cellIndex];
        const fondo = c.bottom - parseFloat(p.bottom), alto = fondo - parseFloat(p.height);
        const cifra = (cella) => {
          const t = cella.querySelector("span"), f = getComputedStyle(t), x = document.createElement("canvas").getContext("2d");
          x.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`;
          const m = x.measureText("8"), r = t.getBoundingClientRect(), mezzo = r.top + r.height / 2;
          return [mezzo - m.actualBoundingBoxAscent / 2, mezzo + m.actualBoundingBoxAscent / 2, r.top];
        };
        const [sopraSotto, , tondoSotto] = cifra(sotto);
        return { suo: alto - cifra(td)[1], altrui: Math.min(sopraSotto, tondoSotto) - fondo, fuori: fondo - c.bottom };
      });
      const dove = `${w}${hash}: ${JSON.stringify(r)}`;
      assert.ok(r.suo >= 1 && r.fuori <= 0, dove);
      assert.ok(r.suo * 2 < r.altrui, dove);
      await contesto.close();
    }
  }
});

test("il pallino non ruba il tocco al giorno", async () => {
  const { page, contesto } = await banco(misure(390));
  const chi = await page.locator(".cal-d.ev").first().evaluate((td) => {
    const p = getComputedStyle(td, "::after"), r = td.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.bottom - parseFloat(p.bottom) - parseFloat(p.height) / 2)?.closest("a")?.getAttribute("href");
  });
  assert.equal(chi, "#g4");
  await contesto.close();
});

test("al dito ogni giorno è almeno 44×44 a 360 e 390 con 16 px ai lati, per mesi di quattro, cinque e sei righe", async () => {
  const tutti = Array.from({ length: 31 }, (_, i) => i + 1);
  for (const w of [360, 390]) {
    for (const [giorni, vuoti, righe] of [[28, 0, 4], [31, 1, 5], [30, 6, 6]]) {
      for (const hash of ["", "#grande"]) {
        const { page, contesto } = await banco(misure(w), mese({ giorni, vuoti, date: tutti.slice(0, giorni) }), hash);
        assert.equal(await page.locator(".cal-g tbody tr").count(), righe);
        const piccoli = await page.locator(".cal-d a").evaluateAll((l) => l.map((a) => a.getBoundingClientRect()).filter((r) => r.width < 43.9 || r.height < 43.9).map((r) => `${r.width}×${r.height}`));
        assert.deepEqual(piccoli, [], `${w}${hash} ${righe} righe`);
        const [scheda, griglia, largo] = await page.evaluate(() => {
          const c = document.querySelector(".cal").getBoundingClientRect(), g = document.querySelector(".cal-g").getBoundingClientRect();
          return [[c.left, c.right], [g.left, g.right], document.documentElement.scrollWidth];
        });
        assert.ok(griglia[0] >= scheda[0] && griglia[1] <= scheda[1], `la griglia esce dalla scheda: ${griglia} in ${scheda}`);
        assert.ok(scheda[1] - scheda[0] - (griglia[1] - griglia[0]) <= 12, "sotto i 520 la griglia usa quasi tutta la scheda");
        assert.equal(largo, w);
        await contesto.close();
      }
    }
  }
});

test("un mese senza date ha le righe alte come gli altri", async () => {
  for (const [w, alto] of [[1440, 36], [390, 44]]) {
    const { page, contesto } = await banco(misure(w), mese({ giorni: 28, vuoti: 0, oggi: 0, date: [] }));
    assert.deepEqual(await page.locator(".cal-g tbody tr").evaluateAll((l) => l.map((r) => r.offsetHeight)), [alto, alto, alto, alto]);
    await contesto.close();
  }
});

test("a 195 px col testo grande: niente si accavalla, ‹ e › restano insieme, niente scorre di lato", async () => {
  for (const nome of ["Settembre 2026", "Precipitevolissimevolmente 2026"]) {
    const { page, contesto } = await banco(misure(195), mese({ nome, giorni: 30, vuoti: 6 }), "#grande");
    const r = await page.evaluate(() => {
      const q = (e) => e.getBoundingClientRect();
      const testo = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      const tocca = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      const pezzi = [testo(document.querySelector(".cal-h h2")), ...[...document.querySelectorAll(".cal-nav .btn")].map(q)];
      const scritte = [...document.querySelectorAll(".cal-d span, .wd [aria-hidden]")].map(testo);
      const scheda = q(document.querySelector(".cal"));
      const [prima, dopo] = [...document.querySelectorAll(".cal-nav-g .btn")].map(q);
      return {
        sopra: pezzi.some((a, i) => pezzi.some((b, j) => i < j && tocca(a, b))),
        attaccate: scritte.filter((a, i) => i && Math.abs(a.top - scritte[i - 1].top) < 4 && a.left - scritte[i - 1].right < 2).length,
        fuori: pezzi.some((a) => a.left < scheda.left || a.right > scheda.right),
        frecce: prima.top === dopo.top,
        largo: document.documentElement.scrollWidth,
      };
    });
    assert.deepEqual(r, { sopra: false, attaccate: 0, fuori: false, frecce: true, largo: 195 }, nome);
    await contesto.close();
  }
});

test("la data dell'elenco sta sulla prima riga del nome; il collegamento si tocca su 44 senza distanziare le righe", async () => {
  const { page, contesto } = await banco(misure(390));
  const r = await page.evaluate(() => [...document.querySelectorAll(".cal-l li")].map((li) => {
    const a = li.querySelector("a"), righe = (e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()]; };
    return { scarto: righe(li.querySelector(".q"))[0].top - righe(a)[0].top, righe: new Set(righe(a).map((x) => x.top)).size, voce: li.offsetHeight, alto: a.getBoundingClientRect().height, largo: a.getBoundingClientRect().width };
  }));
  assert.ok(r[1].righe > 1, "serve un nome su più righe");
  for (const { scarto, alto, largo } of r) {
    assert.ok(Math.abs(scarto) < 6, `data a ${scarto} px dalla prima riga`);
    assert.ok(alto >= 44 && largo >= 44, `${largo}×${alto}`);
  }
  assert.ok(Math.abs(r[0].voce - 52) <= 1, `nome e orario occupano ${r[0].voce}, non 28 + 24`);
  await contesto.close();
});

test("cal-posto non si vede, non si raggiunge e tiene il posto: ‹ › stanno fermi", async () => {
  for (const w of [360, 1440]) {
    const { page, contesto } = await banco(misure(w));
    const posto = () => page.locator(".cal-nav-g").boundingBox();
    const prima = await posto();
    await page.locator(".cal-nav>.btn").evaluate((e) => e.classList.add("cal-posto"));
    assert.deepEqual(await posto(), prima);
    assert.equal(await page.getByRole("link", { name: "Oggi" }).count(), 0);
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Mese precedente");
    await contesto.close();
  }
});

test("premuto si scurisce; oggi premuto o col mouse sopra resta leggibile; col dito niente hover", async () => {
  const { page, contesto } = await banco();
  const fondo = (n) => page.locator(".cal-d a>span").nth(n).evaluate((e) => getComputedStyle(e).backgroundColor);
  for (const [n, atteso] of [[0, velo], [1, sopra]]) {
    await page.locator(".cal-d a").nth(n).hover();
    await page.waitForTimeout(300);
    assert.equal(await fondo(n), atteso, "col mouse sopra");
    await page.mouse.down();
    assert.equal(await fondo(n), atteso, "premuto");
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
  await contesto.close();
  const dito = await banco(misure(390));
  await dito.page.locator(".cal-d a").first().hover();
  await dito.page.waitForTimeout(300);
  assert.equal(await dito.page.locator(".cal-d a>span").first().evaluate((e) => getComputedStyle(e).backgroundColor), "rgba(0, 0, 0, 0)");
  await dito.page.locator(".cal-d.oggi a").hover(); // senza hover resta solo la pressione
  await dito.page.mouse.down();
  await dito.page.waitForTimeout(300);
  assert.equal(await dito.page.locator(".cal-d.oggi a>span").evaluate((e) => getComputedStyle(e).backgroundColor), sopra, "oggi premuto col dito");
  await dito.contesto.close();
});

test("colori forzati: oggi è pieno, il pallino si vede, la scheda ha il contorno", async () => {
  const { page, contesto } = await banco(misure(1440, { forcedColors: "active" }));
  const carta = await stile(page, "body", "backgroundColor");
  const pieno = async (sel) => {
    const f = await stile(page, sel, "backgroundColor");
    assert.ok(f !== carta && f !== "rgba(0, 0, 0, 0)", `${sel}: ${f}`);
    assert.notEqual(await stile(page, sel, "color"), f, sel);
  };
  await pieno(".cal-d.oggi a>span");
  assert.equal(await stile(page, ".cal-d.oggi", "backgroundColor", "::after"), await stile(page, ".cal-d.oggi a>span", "color"), "il pallino sul tondo di oggi è del colore della cifra");
  const prima = await stile(page, ".cal-d.oggi a>span", "backgroundColor");
  await page.locator(".cal-d.oggi a").hover();
  await page.waitForTimeout(300);
  assert.equal(await stile(page, ".cal-d.oggi a>span", "backgroundColor"), prima, "col mouse sopra");
  assert.notEqual(await stile(page, ".cal-d.ev:not(.oggi)", "backgroundColor", "::after"), carta); // quello di oggi sta sul tondo, provato sopra
  assert.equal(await stile(page, ".cal", "borderTopStyle"), "solid");
  await page.evaluate((html) => { document.body.innerHTML = html; }, mese({ date: [4, 19] }));
  await pieno(".cal-d.oggi>span"); // oggi senza date
  await contesto.close();
});

// ---------- data-stessa ----------
const posto = (page) => page.evaluate(() => [history.length, location.search + location.hash]);

test("data-stessa: il cambio mese sostituisce la voce della cronologia, col clic e con Invio; fuori di lì ne aggiunge una", async () => {
  for (const come of ["clic", "invio"]) {
    const { page, contesto } = await banco(); // il banco è scritto dopo: l'ascoltatore vale per ciò che nasce dopo
    const [voci] = await posto(page);
    const freccia = page.getByRole("link", { name: "Mese successivo" });
    if (come === "clic") await freccia.click(); else await freccia.press("Enter");
    await page.waitForURL(/\?mese=1$/);
    assert.deepEqual(await posto(page), [voci, "?mese=1"], come);
    await contesto.close();
  }
  const { page, contesto } = await banco();
  const [voci] = await posto(page);
  await page.evaluate(() => document.querySelector("[data-stessa]").removeAttribute("data-stessa"));
  await page.getByRole("link", { name: "Mese successivo" }).click();
  await page.waitForURL(/\?mese=1$/);
  assert.equal((await posto(page))[0], voci + 1);
  await contesto.close();
});

test("data-stessa sul collegamento stesso, anche con target=_self; con un # di un'altra pagina sostituisce", async () => {
  const { page, contesto } = await banco(misure(1440), '<a data-stessa href="?vista=anno#cima" target="_self">Anno</a>');
  const [voci] = await posto(page);
  await page.getByRole("link").click();
  await page.waitForURL(/vista=anno/);
  assert.deepEqual(await posto(page), [voci, "?vista=anno#cima"]);
  await contesto.close();
});

test("data-stessa: restano del browser i clic con tasti o tasto centrale, download, target, altra origine, #qualcosa e il clic annullato dall'app", async () => {
  const { page, contesto } = await banco(misure(1440), "<div data-stessa></div>");
  const presi = await page.evaluate(() => {
    let preso;
    // dopo quello della libreria: segna se il clic è già stato preso, e ferma la navigazione
    addEventListener("click", (e) => { preso = e.defaultPrevented; e.preventDefault(); });
    const casi = {
      ctrl: { clic: { ctrlKey: true } }, cmd: { clic: { metaKey: true } }, maiusc: { clic: { shiftKey: true } }, alt: { clic: { altKey: true } }, centrale: { clic: { button: 1 } },
      download: { a: { download: "x" } }, target: { a: { target: "_blank" } }, origine: { a: { href: "https://example.org/" } }, posta: { a: { href: "mailto:a@example.org" } },
      ancora: { a: { href: "#elenco" } }, ancoraVuota: { a: { href: "#" } },
    };
    const fuori = {};
    for (const [nome, { a = {}, clic = {} }] of Object.entries(casi)) {
      const l = document.querySelector("[data-stessa]").appendChild(document.createElement("a"));
      l.textContent = nome;
      for (const [k, v] of Object.entries({ href: "?mese=2", ...a })) l.setAttribute(k, v);
      preso = undefined;
      l.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...clic }));
      fuori[nome] = preso;
      l.remove();
    }
    return fuori;
  });
  assert.deepEqual(presi, { ctrl: false, cmd: false, maiusc: false, alt: false, centrale: false, download: false, target: false, origine: false, posta: false, ancora: false, ancoraVuota: false });
  // l'app annulla su document, con un ascoltatore nato dopo pindot.js: la pagina resta dov'è
  const prima = await posto(page);
  await page.evaluate(() => {
    document.addEventListener("click", (e) => e.preventDefault());
    document.querySelector("[data-stessa]").innerHTML = '<a href="?mese=2" target="_self">Gennaio</a>';
  });
  await page.getByRole("link").click();
  await page.waitForTimeout(300);
  assert.deepEqual(await posto(page), prima);
  await contesto.close();
});

test("si tocca tutta la casella, anche negli angoli", async () => {
  for (const w of [1440, 390]) {
    const { page, contesto } = await banco(misure(w));
    const fuori = await page.locator(".cal-d.ev").first().evaluate((td) => {
      const r = td.getBoundingClientRect(), a = td.querySelector("a");
      return [[r.left + 1, r.top + 1], [r.right - 1, r.top + 1], [r.left + 1, r.bottom - 1], [r.right - 1, r.bottom - 1]]
        .filter(([x, y]) => document.elementFromPoint(x, y)?.closest("a") !== a).length;
    });
    assert.equal(fuori, 0, `${w}: angoli che non si toccano`);
    await contesto.close();
  }
});

test("a 412 i mesi stanno accanto ai comandi; a 360 e 390 vanno tutti sotto", async () => {
  for (const [w, accanto] of [[360, false], [390, false], [412, true]]) {
    const { page, contesto } = await banco(misure(w));
    for (const nome of ["Dicembre 2026", "Novembre 2026", "Febbraio 2027", "Settembre 2027"]) {
      await page.locator(".cal-h h2").evaluate((h, n) => { h.textContent = n; }, nome);
      const alta = await page.locator(".cal-h").evaluate((e) => e.offsetHeight);
      assert.equal(alta === 44, accanto, `${w} ${nome}: testata ${alta}`);
    }
    await contesto.close();
  }
});

test("data-stessa dentro una linguetta: resta quella aperta, anche col # di qualcosa al suo interno e con lo stesso filtro", async () => {
  const html = `<div class="viste" data-viste aria-label="Parti"><a href="#soci">Soci</a><a href="#date">Date</a></div><a href="#fuori">Salta</a><nav data-stessa><a href="?tutti=1">Tutti</a></nav>
    <section id="soci">Soci</section><section id="date"><a href="#giorno">il 4</a><p id="giorno">Il 4</p><nav data-stessa><a href="?mese=1">Gennaio</a></nav></section>
    <div class="viste" data-viste aria-label="Vista"><a href="#elenco">Elenco</a><a href="#mappa">Mappa</a></div><section id="elenco">e</section><section id="mappa">m</section><p id="fuori">Fuori</p>`;
  const contesto = await amb.browser.newContext(misure(1440));
  const page = await contesto.newPage();
  await page.route("**/banco*", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><script src="/pindot/pindot.js" defer></script><body>${html}</body>` }));
  await page.goto(amb.url("banco"));
  const stato = () => page.evaluate(() => [location.search + location.hash, history.length, document.getElementById("date").hidden]);
  const premi = async (nome) => {
    await page.evaluate(() => { window.vecchia = true; });
    await page.getByRole("link", { name: nome }).click({ timeout: 3000 });
    await page.waitForFunction(() => !window.vecchia && document.getElementById("date").getAttribute("role"), null, { timeout: 3000 });
  };
  await page.getByRole("tab", { name: "Date" }).click();
  const [, voci] = await stato();
  await premi("Gennaio");
  assert.deepEqual(await stato(), ["?mese=1#date", voci, false]);
  await premi("Gennaio"); // lo stesso filtro di adesso: si ricarica come prima, non un salto al #
  assert.deepEqual(await stato(), ["?mese=1#date", voci, false], "stesso filtro");
  await page.getByRole("link", { name: "il 4" }).click();
  const [, dopo] = await stato();
  await premi("Gennaio");
  assert.deepEqual(await stato(), ["?mese=1#date", dopo, false], "# dentro il pannello");
  // l'indirizzo dice altro (un collegamento della pagina, un altro gruppo): vale il pannello del collegamento premuto
  for (const altrove of [() => page.getByRole("link", { name: "Salta" }).click(), () => page.getByRole("tab", { name: "Mappa" }).click()]) {
    await altrove();
    await premi("Gennaio");
    assert.deepEqual([(await stato())[0], (await stato())[2]], ["?mese=1#date", false]);
  }
  // un # che non è di un pannello non si porta dietro
  await page.goto(amb.url("banco#fuori"));
  await premi("Tutti");
  assert.equal(await page.evaluate(() => location.search + location.hash), "?tutti=1");
  await contesto.close();
});

test("senza script il calendario si vede e il cambio mese è un collegamento normale", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  assert.equal(await page.locator(".cal-g").count(), 4);
  const voci = await page.evaluate(() => history.length);
  await page.getByRole("link", { name: "Mese successivo" }).first().click();
  await page.waitForURL(/mese=2027-01/);
  assert.equal(await page.evaluate(() => history.length), voci + 1);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("pagina: ogni #… ha un arrivo, i conti dei giorni tornano, anche nel Codice; il filo di «Nessuna data» è intero", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  const r = await page.evaluate(() => {
    const codice = new DOMParser().parseFromString(document.querySelector(".cam-codice").textContent, "text/html");
    const guasti = [];
    for (const [dove, doc] of [["pagina", document], ["codice", codice]]) {
      // una data di più giorni si segna su ciascuno
      for (const q of doc.querySelectorAll(".cal-l .q")) {
        const [, da, al] = q.textContent.match(/^dal (\d+) al (\d+)$/) || [];
        const segnati = [...q.closest(".cal").querySelectorAll(".cal-d.ev span")].map((s) => +s.textContent);
        for (let g = +da; da && g <= +al; g++) if (!segnati.includes(g)) guasti.push(`${dove}: il ${g} è in «${q.textContent}» e non è segnato`);
      }
      for (const a of doc.querySelectorAll('a[href^="#"]')) if (!doc.getElementById(a.getAttribute("href").slice(1))) guasti.push(`${dove}: ${a.getAttribute("href")} non arriva`);
      for (const a of doc.querySelectorAll(".cal-d a")) {
        const [, giorno, quante] = a.getAttribute("aria-label").match(/^(\d+) \S+, ([\d.]+) dat/);
        const voci = [...a.closest(".cal").querySelectorAll(".cal-l .q")].filter((q) => {
          const [, da, al = da] = q.textContent.match(/(\d+)(?: al (\d+))?/);
          return +giorno >= +da && +giorno <= +al;
        }).length;
        if (voci !== +quante) guasti.push(`${dove}: il ${giorno} dice ${quante}, l'elenco ha ${voci}`);
      }
    }
    return guasti;
  });
  assert.deepEqual(r, []);
  const [filo, posto] = await page.locator(".cal-v").evaluate((v) => {
    const s = getComputedStyle(v.parentNode);
    return [v.getBoundingClientRect().width, v.parentNode.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)];
  });
  assert.ok(Math.abs(filo - posto) < 1, `filo ${filo} in ${posto}`);
  await contesto.close();
});

test("in stampa, anche senza «grafica in background», oggi resta pieno e il pallino delle date c'è", async () => {
  const { page, contesto } = await banco();
  await page.emulateMedia({ media: "print" });
  assert.equal(await stile(page, ".cal-d.oggi span", "printColorAdjust"), "exact");
  assert.equal(await stile(page, ".cal-d.ev", "printColorAdjust", "::after"), "exact");
  await contesto.close();
});
