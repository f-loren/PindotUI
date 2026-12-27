// La barra galleggiante su una pagina vera: posizioni, veli, fuoco, nome lungo, zona sicura.
const test = require("node:test");
const assert = require("node:assert/strict");
const { LARGHEZZE, avvia, misure, apri, senzaConteggio } = require("./aiuto");

const PAGINA = "prove/pagine/barra.html";
const LUNGO = "Assemblea straordinaria del coordinamento interprovinciale delle associazioni di volontariato e promozione sociale";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const apre = (larghezza, hash = "", altro) => apri(amb.browser, amb.url(PAGINA + hash), misure(larghezza, altro));
const fermo = (page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)))));
const nome = async (page, testo) => { await page.locator(".bar-title").evaluate((e, t) => { e.textContent = t; }, testo); await fermo(page); };
const comandi = async (page, parole) => {
  await page.locator(".acts").evaluate((e, p) => { e.innerHTML = p.map((t, i) => `<button type="button" class="btn${i ? "" : " pri"}">${t}</button>`).join("\n"); }, parole);
  await fermo(page);
};
const CINQUE = ["Nuovo socio", "Scarica l’elenco", "Invia promemoria", "Stampa le tessere", "Archivia"];

const rettangoli = (page) => page.evaluate(() => {
  const r = (s) => { const q = document.querySelector(s).getBoundingClientRect(); return { x: q.left, y: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; };
  return { barra: r(".bar"), nav: r(".bar-l"), nome: r(".bar-title"), comandi: r(".acts"), largo: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight };
});
const separati = (a, b) => a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y;

// i punti della finestra coperti dai veli che non appartengono alla barra: un tocco lì prenderebbe il contenuto
const scoperti = (page) => page.evaluate(() => {
  const barra = document.querySelector(".bar"), b = barra.getBoundingClientRect(), a = document.querySelector(".acts").getBoundingClientRect();
  const zone = [[0, b.bottom + 11]];
  if (innerWidth < 760) zone.push([a.top - 11, innerHeight - 1]);
  const male = [];
  for (const [da, fino] of zone) {
    for (let y = da; y <= fino; y += 3) {
      for (let i = 0; i <= 10; i++) {
        const x = b.left + 1 + (b.width - 2) * i / 10;
        const el = document.elementFromPoint(x, y);
        if (el && !el.closest(".bar")) male.push(`${Math.round(x)},${Math.round(y)} ${el.id || el.tagName}`);
      }
    }
  }
  return male.slice(0, 5);
});

// in più, sui due lati delle soglie: 760 e 1000 esatti compresi
for (const w of [...LARGHEZZE, 759, 760, 761, 1000, 1001]) {
  for (const hash of LARGHEZZE.includes(w) ? ["", "#grande"] : [""]) {
    test(`${w} px${hash}: pillole al loro posto, niente sopra niente, velo pieno, ultima riga raggiungibile`, async () => {
      const { page, contesto, errori } = await apre(w, hash);
      for (const [titolo, parole] of [["Soci", ["Nuovo socio", "Scarica"]], [LUNGO, ["Iscrivi"]], ["Iscrizioni", CINQUE], [LUNGO, CINQUE]]) {
        await nome(page, titolo);
        await comandi(page, parole);
        const caso = `${titolo.slice(0, 10)} + ${parole.length}`;
        const r = await rettangoli(page);
        assert.equal(r.largo, r.vw, `${caso}: scorre di lato`);
        if (w >= 759 && w <= 761 && parole.length === 1) assert.ok(r.comandi.h <= 64, `${caso}: un comando solo va su più righe (${r.comandi.h})`);
        assert.ok(r.nav.x >= 16 - 1 && r.nav.y >= 0 && r.nav.y < 40, `${caso}: nome non in alto a sinistra`);
        assert.ok(separati(r.nav, r.comandi) && separati(r.nome, r.comandi), `${caso}: nome e comandi si sovrappongono`);
        assert.ok(r.comandi.x >= 0 && r.comandi.r <= r.vw && r.comandi.b <= r.vh, `${caso}: comandi fuori`);
        if (titolo === "Soci") assert.ok(await page.locator(".bar-title").evaluate((e) => e.scrollWidth <= e.clientWidth), `${caso}: puntini su un nome corto`);
        else assert.ok(r.nome.w >= 80, `${caso}: del nome resta ${r.nome.w}`);
        if (w < 760) {
          assert.ok(Math.abs((r.comandi.x + r.comandi.r) / 2 - r.vw / 2) <= 1, `${caso}: non al centro`);
          assert.ok(Math.abs(r.vh - r.comandi.b - 16) <= 1, `${caso}: non in basso`);
        } else {
          assert.ok(r.comandi.y < 40, `${caso}: non in alto`);
          const lunga = await page.locator(".bar.lunga").count();
          if (w > 1000 && !lunga) assert.ok(Math.abs((r.comandi.x + r.comandi.r) / 2 - (r.barra.x + r.barra.r) / 2) <= 1, `${caso}: non al centro`);
          else assert.ok(Math.abs(r.barra.r - 16 - r.comandi.r) <= 1, `${caso}: non a destra`);
        }
        await page.evaluate(() => scrollTo(0, 300));
        await fermo(page);
        assert.deepEqual(await scoperti(page), [], `${caso}: si tocca il contenuto sotto il velo`);
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await fermo(page);
        const fine = await page.evaluate(() => ({ ultima: document.querySelector("#r30").getBoundingClientRect().bottom, velo: innerWidth < 760 ? document.querySelector(".acts").getBoundingClientRect().top - 12 : innerHeight }));
        assert.ok(fine.ultima <= fine.velo + 0.5, `${caso}: ultima riga sotto il velo (${fine.ultima} > ${fine.velo})`);
        await page.evaluate(() => scrollTo(0, 0));
      }
      assert.deepEqual(errori, []);
      await contesto.close();
    });
  }
}

for (const w of [360, 900, 1440]) {
  test(`${w} px: col Tab, in giù e in su, il fuoco non finisce sotto la barra o i comandi`, async () => {
    const { page, contesto } = await apre(w);
    await comandi(page, CINQUE);
    const coperto = () => page.evaluate(() => {
      const el = document.activeElement;
      if (!el.closest("main")) return null;
      const r = el.getBoundingClientRect(), su = document.querySelector(".bar").getBoundingClientRect().bottom;
      const giu = innerWidth < 760 ? document.querySelector(".acts").getBoundingClientRect().top : innerHeight;
      return r.top >= su && r.bottom <= giu ? null : `${el.id}: ${Math.round(r.top)}-${Math.round(r.bottom)} fuori da ${Math.round(su)}-${Math.round(giu)}`;
    });
    const male = [];
    await page.locator("#r1").focus();
    for (let i = 0; i < 29; i++) { await page.keyboard.press("Tab"); male.push(await coperto()); }
    for (let i = 0; i < 29; i++) { await page.keyboard.press("Shift+Tab"); male.push(await coperto()); }
    assert.deepEqual(male.filter(Boolean), []);
    await contesto.close();
  });
}

test("1440: «lunga» solo quando serve; puntini e title solo se non ci sta nemmeno così", async () => {
  const { page, contesto, errori } = await apre(1440);
  const stato = () => page.evaluate(() => {
    const t = document.querySelector(".bar-title");
    return { lunga: document.querySelector(".bar").classList.contains("lunga"), puntini: t.scrollWidth > t.clientWidth, title: t.getAttribute("title"), testo: t.textContent };
  });
  assert.deepEqual(await stato(), { lunga: false, puntini: false, title: null, testo: "Soci" });
  const medio = "Assemblea straordinaria del coordinamento provinciale";
  await nome(page, medio);
  assert.deepEqual(await stato(), { lunga: true, puntini: false, title: null, testo: medio });
  await nome(page, LUNGO + " " + LUNGO);
  assert.deepEqual(await stato(), { lunga: true, puntini: true, title: LUNGO + " " + LUNGO, testo: LUNGO + " " + LUNGO });
  await nome(page, "Soci");
  assert.deepEqual(await stato(), { lunga: false, puntini: false, title: null, testo: "Soci" });
  // cambiano i comandi, non il nome
  await nome(page, medio);
  await comandi(page, []);
  assert.equal((await stato()).lunga, false);
  await comandi(page, CINQUE.slice(0, 3));
  assert.equal((await stato()).lunga, true);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("1440: con una conferma armata la barra non si riordina", async () => {
  const { page, contesto } = await apre(1440);
  await nome(page, "Assemblea straordinaria dei soci di zona");
  await page.locator(".acts").evaluate((e) => { e.innerHTML = `<button type="button" class="btn pericolo" data-conferma="Sì, elimina definitivamente tutte le iscrizioni dell’anno">Elimina</button>`; });
  await fermo(page);
  assert.equal(await page.locator(".bar.lunga").count(), 0);
  await page.locator(".acts .btn").click();
  await fermo(page);
  assert.equal(await page.locator(".bar.lunga").count(), 0);
  await contesto.close();
});

test("1440: vale anche per una barra nata dopo", async () => {
  const { page, contesto } = await apre(1440);
  await page.evaluate((t) => {
    const b = document.querySelector(".bar"), nuova = b.cloneNode(true);
    b.remove();
    nuova.querySelector(".bar-title").textContent = t;
    document.body.prepend(nuova);
  }, "Assemblea straordinaria del coordinamento provinciale");
  await fermo(page);
  assert.equal(await page.locator(".bar.lunga").count(), 1);
  await contesto.close();
});

test("acts vuota o tutta nascosta: non si vede, niente velo in basso né spazio", async () => {
  const { page, contesto } = await apre(390);
  const stato = () => page.evaluate(() => ({
    acts: getComputedStyle(document.querySelector(".acts")).display,
    velo: getComputedStyle(document.querySelector(".bar"), "::after").content,
    sotto: getComputedStyle(document.body).paddingBottom,
  }));
  assert.equal((await stato()).acts, "flex");
  for (const html of ["\n  ", "<button type=\"button\" class=\"btn\" hidden>x</button>"]) {
    await page.locator(".acts").evaluate((e, h) => { e.innerHTML = h; }, html);
    assert.deepEqual(await stato(), { acts: "none", velo: "none", sotto: "0px" });
  }
  await contesto.close();
});

test("zoom 200% con testo grande e cinque comandi: niente esce", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + "#grande"), misure(720, { viewport: { width: 360, height: 450 }, deviceScaleFactor: 2 }));
  await nome(page, "Precipitevolissimevolmenteprecipitevolissimevolmente");
  await comandi(page, [...CINQUE.slice(0, 4), "Precipitevolissimevolmenteprecipitevolissimevolmente"]);
  const fuori = await page.evaluate(() => [...document.querySelectorAll(".bar *")].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width && !e.closest(".sr") && (r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5);
  }).map((e) => e.className));
  assert.deepEqual(fuori, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  await contesto.close();
});

test("comandi trasparenti salvo giallo e nero; il pericolo premuto resta rosso", async () => {
  const { page, contesto } = await apre(1440);
  await page.locator(".acts").evaluate((e) => { e.innerHTML = `<button class="btn pri">a</button><button class="btn nero">b</button><button class="btn">c</button><button class="btn pericolo">d</button>`; });
  const fondi = () => page.locator(".acts .btn").evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor));
  const prima = await fondi();
  assert.deepEqual(prima.map((c) => c === "rgba(0, 0, 0, 0)"), [false, false, true, true]);
  await page.locator(".acts .btn.pericolo").hover();
  await page.mouse.down();
  await page.waitForTimeout(250);
  assert.equal((await fondi())[3], "rgb(179, 38, 30)");
  await page.mouse.up();
  await page.locator(".acts .btn").nth(2).hover();
  await page.waitForTimeout(250);
  assert.notEqual((await fondi())[2], "rgba(0, 0, 0, 0)", "niente fondo al passaggio");
  await contesto.close();
});

test("«trasparenza ridotta»: pillole bianche piene, senza sfocatura", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto } = await apre(w);
    const cdp = await contesto.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
    await page.waitForTimeout(250); // il fondo del comando sfuma
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".bar-l, .acts")].map((e) => {
      const s = getComputedStyle(e);
      return [s.backgroundColor, s.backdropFilter];
    })), [["rgb(255, 255, 255)", "none"], ["rgb(255, 255, 255)", "none"]]);
    await contesto.close();
  }
});

test("zona sicura: le pillole stanno dentro, i veli arrivano ai bordi", async () => {
  const { page, contesto } = await apre(390);
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 40, bottom: 34, left: 20, right: 20 } });
  await fermo(page);
  const r = await rettangoli(page);
  assert.equal(r.nav.y, 52);
  assert.equal(r.nav.x, 36);
  assert.equal(r.vh - r.comandi.b, 50);
  assert.ok(r.comandi.x >= 36 && r.comandi.r <= r.vw - 36);
  await page.evaluate(() => scrollTo(0, 300));
  await fermo(page);
  assert.equal(await page.evaluate(() => document.querySelector(".bar").getBoundingClientRect().top), 52);
  assert.deepEqual(await scoperti(page), []);
  await contesto.close();
});

test("senza script: posizioni giuste e velo in basso di una riga", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto } = await apre(w, "", { javaScriptEnabled: false });
    const r = await rettangoli(page);
    assert.ok(separati(r.nav, r.comandi));
    assert.ok(w < 760 ? r.vh - r.comandi.b === 16 : r.comandi.y < 40);
    await contesto.close();
  }
});

// un token colore come lo calcola il browser
const colore = (page, nome) => page.evaluate((v) => {
  const e = document.body.appendChild(document.createElement("i"));
  e.style.color = `var(--${v})`;
  const c = getComputedStyle(e).color;
  e.remove();
  return c;
}, nome);
const conHome = (page) => page.locator(".bar-nav").evaluate((e) => e.insertAdjacentHTML("beforeend",
  `<a class="bar-home" href="#su" aria-label="Home"><svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#home"/></svg></a>`));

test("Indietro e Home: vetro sfocato, pressione (ferma con «movimento ridotto»), Home tolta se Indietro porta a «/»", async () => {
  for (const [ridotto, stretti] of [["no-preference", ["matrix(0.97, 0, 0, 0.97, 0, 0)", "matrix(0.94, 0, 0, 0.94, 0, 0)"]], ["reduce", ["none", "none"]]]) {
    const { page, contesto } = await apre(1440, "", { reducedMotion: ridotto });
    await conHome(page);
    assert.deepEqual(await page.locator(".bar-l, .bar-home, .acts").evaluateAll((l) => l.map((e) => getComputedStyle(e).backdropFilter)), Array(3).fill("blur(20px)"));
    for (const [i, sel] of [".bar-back", ".bar-home"].entries()) {
      await page.locator(sel).hover();
      await page.mouse.down();
      await page.waitForTimeout(250);
      assert.equal(await page.locator(sel).evaluate((e) => getComputedStyle(e).transform), stretti[i], `${sel} ${ridotto}`);
      await page.mouse.up();
    }
    await page.locator(".bar-back").evaluate((e) => e.setAttribute("href", "/"));
    assert.equal(await page.locator(".bar-home").evaluate((e) => getComputedStyle(e).display), "none");
    await contesto.close();
  }
});

test("sul telefono: la pillola in basso ha il suo fondo, i suoi spazi e l'altezza; il passaggio non resta attaccato al dito", async () => {
  const { page, contesto } = await apre(390);
  await conHome(page);
  assert.deepEqual(await page.locator(".acts").evaluate((e) => {
    const s = getComputedStyle(e);
    return [s.backgroundColor, s.padding, s.minHeight];
  }), [await colore(page, "velo-barra-tel"), "4px 8px", "56px"]);
  const fondo = () => page.locator(".bar-home").evaluate((e) => getComputedStyle(e).backgroundColor);
  const riposo = await fondo();
  await page.locator(".bar-home").tap();
  await page.waitForTimeout(250);
  assert.equal(await fondo(), riposo);
  await contesto.close();
});

test("comandi dentro un form: stanno in fila con gli altri; il title dell'app sul nome resta", async () => {
  const { page, contesto } = await apre(1440);
  await page.locator(".acts").evaluate((e) => { e.innerHTML = `<button class="btn">a</button><form><button class="btn">b</button><button class="btn">c</button></form>`; });
  const q = await page.locator(".acts .btn").evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top]; }));
  assert.deepEqual([q[1][0] - q[0][1], q[2][0] - q[1][1], q[1][2] - q[0][2]], [4, 4, 0]);
  await page.locator(".bar-title").evaluate((e) => { e.title = "Il mio"; });
  await nome(page, LUNGO + " " + LUNGO);
  assert.equal(await page.locator(".bar-title").getAttribute("title"), "Il mio");
  await nome(page, "Soci");
  assert.equal(await page.locator(".bar-title").getAttribute("title"), "Il mio");
  await contesto.close();
});

for (const w of [390, 900, 1440]) {
  test(`${w} px: a pagina scorsa il fuoco su un comando della barra non muove la pagina`, async () => {
    const { page, contesto } = await apre(w);
    const cdp = await contesto.newCDPSession(page);
    for (const sopra of [0, 40]) {
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: sopra } });
      await comandi(page, CINQUE);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await fermo(page);
      const y = await page.evaluate(() => scrollY);
      assert.ok(y > 300);
      const male = await page.evaluate(() => [...document.querySelectorAll(".bar a, .bar button")].map((e) => {
        const prima = scrollY;
        e.focus();
        return scrollY === prima ? null : `${e.textContent.trim()}: ${prima} → ${scrollY}`;
      }).filter(Boolean));
      assert.deepEqual(male, [], `zona sicura ${sopra}`);
      await page.locator("#r30").focus();
      for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement.matches(".bar-back"))); i++) await page.keyboard.press("Shift+Tab");
      await page.locator("#r30").evaluate((e) => e.blur());
    }
    await contesto.close();
  });
}

test("comandi tutti nascosti dentro un form: niente pillola vuota, velo né spazio", async () => {
  const { page, contesto } = await apre(390);
  const stato = () => page.evaluate(() => ({
    acts: getComputedStyle(document.querySelector(".acts")).display,
    velo: getComputedStyle(document.querySelector(".bar"), "::after").content,
    sotto: getComputedStyle(document.body).paddingBottom,
    fuoco: getComputedStyle(document.documentElement).scrollPaddingBottom,
  }));
  const metti = (h) => page.locator(".acts").evaluate((e, h) => { e.innerHTML = h; }, h);
  for (const html of [`<form><input type="hidden" name="x"><button class="btn pri" hidden>Salva</button></form>`, `<form hidden><button class="btn pri">Salva</button></form>`,
    `<form hidden><div><button class="btn pri">Salva</button></div></form>`]) {
    await metti(html);
    assert.deepEqual(await stato(), { acts: "none", velo: "none", sotto: "0px", fuoco: "auto" }, html);
  }
  await metti(`<form><input type="hidden" name="x"><button class="btn pri">Salva</button></form>`);
  const s = await stato();
  assert.equal(s.acts, "flex");
  assert.notEqual(s.velo, "none");
  assert.notEqual(s.sotto, "0px");
  await contesto.close();
});

test("colori forzati su tema scuro: i due veli hanno il fondo Canvas e la pagina non scorre di lato", async () => {
  for (const w of [390, 1440]) {
    const { page, contesto } = await apre(w, "", { forcedColors: "active", colorScheme: "dark" });
    // ciò che sta dietro resta rosso anche in colori forzati: se si vede, il velo non copre
    await page.addStyleTag({ content: "main,main a{forced-color-adjust:none;background:red;color:red;border-color:red}" });
    await page.evaluate(() => scrollTo(0, 300));
    await fermo(page);
    const punti = await page.evaluate(() => {
      const barra = document.querySelector(".bar"), a = document.querySelector(".acts").getBoundingClientRect();
      const righe = [3, barra.getBoundingClientRect().bottom + 2];
      if (innerWidth < 760) righe.push(a.top - 6, innerHeight - 4);
      const out = [];
      for (const y of righe) for (let x = 2; x < innerWidth; x += 7) if (document.elementFromPoint(x, y) === barra) out.push([x, Math.round(y)]);
      return out;
    });
    assert.ok(punti.length > 40);
    const png = (await page.screenshot({ scale: "css" })).toString("base64");
    const male = await page.evaluate(async ([png, punti]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      return punti.map(([x, y]) => [x, y, g.getImageData(x, y, 1, 1).data.slice(0, 3).join()]).filter((p) => p[2] !== "0,0,0").slice(0, 5);
    }, [png, punti]);
    assert.deepEqual(male, [], `${w}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), w);
    await contesto.close();
  }
});

// al telefono tre comandi con la parola stanno su una riga
test("tre comandi con parola: sotto i 520 senza icone e su una riga; con due, nascosti o solo icona non cambia", async () => {
  const ic = `<svg class="ic ic-piccola" aria-hidden="true"><use href="../../pindot/icone.svg#plus"/></svg>`;
  const b = (parola, altro = "") => `<button type="button" class="btn" ${altro}>${ic}${parola}</button>`;
  const solo = `<button type="button" class="btn ib" aria-label="Cerca">${ic}</button>`;
  const TRE = b("Pausa") + b("Salta fase") + b("Termina", 'data-conferma="Sì, termina"');
  const metti = async (page, html) => { await page.locator(".acts").evaluate((e, h) => { e.innerHTML = h; }, html); await fermo(page); };
  const stato = (page) => page.locator(".acts .btn").evaluateAll((l) => l.filter((e) => e.getClientRects().length).map((e) => ({
    y: e.offsetTop + (e.offsetParent?.offsetTop ?? 0), w: e.offsetWidth, h: e.offsetHeight, ib: e.classList.contains("ib"),
    icona: getComputedStyle(e.querySelector("svg")).display !== "none", lati: getComputedStyle(e).paddingLeft })));
  for (const w of [360, 390, 519]) {
    const { page, contesto, errori } = await apre(w);
    for (const [caso, html] of [["diretti", TRE], ["in un modulo", b("Pausa") + b("Salta fase") + `<form>${b("Termina")}</form>`]]) {
      await metti(page, html);
      const s = await stato(page);
      assert.equal(new Set(s.map((x) => x.y)).size, 1, `${w} ${caso}: va a capo`);
      assert.deepEqual(s.map((x) => [x.icona, x.lati, x.w >= 44 && x.h >= 44]), Array(3).fill([false, "12px", true]), `${w} ${caso}`);
    }
    await metti(page, TRE + solo);
    assert.deepEqual((await stato(page)).filter((x) => x.ib).map((x) => x.icona), [true], "il solo icona la tiene");
    for (const [caso, html] of [["due", b("Pausa") + b("Termina")], ["uno nascosto", b("Pausa") + b("Salta fase", "hidden") + b("Termina")], ["due e un solo icona", b("Pausa") + b("Termina") + solo], ["modulo nascosto", b("Pausa") + b("Termina") + `<form hidden>${b("Altro")}</form>`]]) {
      await metti(page, html);
      for (const x of await stato(page)) assert.ok(x.icona && (x.ib || x.lati === "16px"), `${w} ${caso}: ${JSON.stringify(x)}`);
    }
    // l'app scopre il terzo e poi lo nasconde di nuovo
    await metti(page, b("Pausa") + b("Salta fase", 'hidden id="salta"') + b("Termina"));
    for (const nascosto of [false, true]) {
      await page.locator("#salta").evaluate((e, n) => { e.hidden = n; }, nascosto);
      await fermo(page);
      assert.equal((await stato(page))[0].icona, nascosto, `salta hidden=${nascosto}`);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  }
  const { page, contesto } = await apre(520);
  await metti(page, TRE);
  assert.deepEqual((await stato(page)).map((x) => x.icona), [true, true, true]);
  await contesto.close();
});

const icona = `<svg class="ic ic-piccola" aria-hidden="true"><use href="../../pindot/icone.svg#plus"/></svg>`;
const parola = (testo, altro = "") => `<button type="button" class="btn" ${altro}>${icona}${testo}</button>`;
const inBarra = async (page, html) => { await page.locator(".acts").evaluate((e, h) => { e.innerHTML = h; }, html); await fermo(page); };
const conIcona = (page) => page.locator(".acts .btn").evaluateAll((l) => l.map((e) => getComputedStyle(e.querySelector("svg")).display !== "none"));

test("fitta: in attesa la larghezza non cambia, e l'anello prende il posto della parola", async () => {
  const { page, contesto, errori } = await apre(390);
  await inBarra(page, parola("Pausa") + parola("Salta fase") + parola("Termina"));
  const misura = () => page.locator(".acts .btn").evaluateAll((l) => l.map((e) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]));
  const prima = await misura();
  await page.locator(".acts .btn").evaluateAll((l) => l.forEach((e) => e.setAttribute("aria-busy", "true")));
  assert.deepEqual(await misura(), prima, "subito");
  await page.waitForTimeout(1500);
  assert.deepEqual(await misura(), prima, "con l'anello");
  const anello = await page.locator(".acts .btn").first().evaluate((e) => {
    const s = getComputedStyle(e, "::before");
    return [s.width, s.opacity, s.borderTopColor, getComputedStyle(e).webkitTextFillColor];
  });
  assert.deepEqual(anello, ["16px", "1", "rgb(28, 27, 25)", "rgba(0, 0, 0, 0)"]);
  await page.locator(".acts .btn").evaluateAll((l) => l.forEach((e) => e.removeAttribute("aria-busy")));
  assert.equal(await page.locator(".acts .btn").first().evaluate((e) => getComputedStyle(e).webkitTextFillColor), "rgb(28, 27, 25)");
  assert.deepEqual(errori, []);
  await contesto.close();
  // in colori forzati il browser ridipinge il testo: la parola deve sparire lo stesso, sotto l'anello
  const forzati = await apre(390, "", { forcedColors: "active" });
  await inBarra(forzati.page, parola("Pausa", 'aria-busy="true"') + parola("Salta fase") + parola("Termina"));
  await forzati.page.waitForTimeout(1500);
  const primo = forzati.page.locator(".acts .btn").first();
  assert.deepEqual(await primo.evaluate((e) => [getComputedStyle(e).forcedColorAdjust, getComputedStyle(e).webkitTextFillColor]), ["none", "rgba(0, 0, 0, 0)"]);
  await forzati.contesto.close();
});

test("fitta: un comando solo icona senza ib tiene l'icona e non conta fra quelli con la parola", async () => {
  const { page, contesto } = await apre(390);
  const soli = [`<button type="button" class="btn" aria-label="Chiudi">${icona}</button>`, `<button type="button" class="btn">${icona}<span class="sr">Cerca</span></button>`,
    `<button type="button" class="btn">\n ${icona.replace("<use", "<title>Aiuto</title><use")}\n </button>`];
  soli.push(`<button type="button" class="btn" aria-label="Quattro">${icona}<span hidden>Quattro</span></button>`);
  await inBarra(page, parola("Pausa") + parola("Salta fase") + parola("Termina") + soli.join(""));
  assert.deepEqual(await conIcona(page), [false, false, false, true, true, true, true]);
  await inBarra(page, parola("Pausa") + parola("Termina") + soli[0]);
  assert.deepEqual(await conIcona(page), [true, true, true]);
  await contesto.close();
});

test("fitta: un comando scoperto conta anche se la pillola non cambia misura", async () => {
  const { page, contesto } = await apre(390);
  await page.addStyleTag({ content: ".bar>.acts{width:340px;height:120px}" });
  await inBarra(page, parola("Pausa") + parola("Salta", 'hidden id="salta"') + parola("Fine"));
  assert.deepEqual(await conIcona(page), [true, true, true]);
  await page.locator("#salta").evaluate((e) => { e.hidden = false; });
  await fermo(page);
  assert.deepEqual(await conIcona(page), [false, false, false]);
  await contesto.close();
});

const segno = (n) => `<svg class="ic ic-piccola" aria-hidden="true"><use href="../../pindot/icone.svg#${n}"/></svg>`;
const PASSI = `<a class="btn passo" href="#r1"><b>${segno("check")}<span class="sr">fatto</span></b>Dati</a>
<a class="btn passo" href="#r2" aria-current="step"><b>2</b>Verifica</a>
<span class="btn passo" role="link" aria-disabled="true" tabindex="0"><b>3</b>Invio</span>
<button type="button" class="btn" aria-pressed="true">Note</button>`;
const passi = async (page, html = PASSI) => { await page.locator(".acts").evaluate((e, h) => { e.innerHTML = h; }, html); await page.waitForTimeout(250); };
const stile = (page, sel, nomi) => page.locator(sel).evaluate((e, nomi) => nomi.map((n) => getComputedStyle(e)[n]), nomi);
const INCHIOSTRO = "rgb(28, 27, 25)", BIANCO = "rgb(255, 255, 255)";

test("passi: numero in un tondo; in corso come acceso col tondo pieno; fatto con la spunta; non raggiungibile attenuato", async () => {
  const { page, contesto, errori } = await apre(1440);
  await passi(page);
  assert.deepEqual(await stile(page, ".passo:nth-child(2)>b", ["width", "height", "borderTopLeftRadius", "backgroundColor", "color"]), ["28px", "28px", "50%", INCHIOSTRO, BIANCO]);
  assert.deepEqual(await stile(page, ".passo:nth-child(3)>b", ["width", "borderTopStyle", "backgroundColor"]), ["28px", "solid", "rgba(0, 0, 0, 0)"]);
  const acceso = await stile(page, "[aria-pressed]", ["backgroundColor", "boxShadow"]);
  assert.equal(acceso[0], BIANCO);
  assert.deepEqual(await stile(page, "[aria-current]", ["backgroundColor", "boxShadow"]), acceso);
  await page.locator("[aria-current]").hover();
  await page.waitForTimeout(250);
  assert.deepEqual(await stile(page, "[aria-current]", ["backgroundColor"]), [BIANCO], "sopra il passo in corso non cambia");
  assert.deepEqual(await stile(page, ".passo[aria-disabled]", ["opacity"]), ["0.4"]);
  const albero = await page.locator(".acts").ariaSnapshot();
  for (const nome of [/link "fatto ?Dati"/, /link "2 ?Verifica"/, /link "3 ?Invio" \[disabled\]/]) assert.match(albero, nome);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("passi al telefono, anche «fitta» e con parole lunghe: tondo intero, spunta in vista, niente esce", async () => {
  for (const w of [320, 360]) {
    const { page, contesto } = await apre(w);
    for (const html of [PASSI, PASSI.replace("Verifica", "Verificadefinitivadelleiscrizioniprovinciali")]) {
      await passi(page, html);
      assert.equal(await page.locator(".bar.fitta").count(), 1);
      const r = await page.evaluate(() => ({
        largo: document.documentElement.scrollWidth, vw: innerWidth,
        tondi: [...document.querySelectorAll(".passo>b")].map((b) => [b.offsetWidth, b.offsetHeight]),
        spunta: document.querySelector(".passo>b>.ic").getBoundingClientRect().width,
        fuori: [...document.querySelectorAll(".acts .btn")].filter((b) => b.getBoundingClientRect().left < 0 || b.getBoundingClientRect().right > innerWidth || b.scrollWidth > b.clientWidth + 1).length,
        bassi: [...document.querySelectorAll(".acts .btn")].filter((b) => b.offsetHeight < 44).length,
      }));
      assert.equal(r.largo, r.vw);
      assert.deepEqual(r.tondi, [[28, 28], [28, 28], [28, 28]]);
      assert.equal(r.spunta, 16);
      assert.deepEqual([r.fuori, r.bassi], [0, 0]);
    }
    await contesto.close();
  }
});

test("passi in colori forzati: il passo in corso è pieno e il suo tondo si stacca", async () => {
  const { page, contesto } = await apre(1440, "", { forcedColors: "active" });
  await passi(page);
  const [pulsante] = await stile(page, "[aria-current]", ["backgroundColor"]);
  const [tondo, numero] = await stile(page, "[aria-current]>b", ["backgroundColor", "color"]);
  assert.notEqual(tondo, pulsante);
  assert.equal(numero, pulsante);
  await contesto.close();
});

const STATO = `<div class="bar-stato"><span>${segno("check")}Salvato</span><span class="av" role="img" aria-label="Ada Neri">AN</span></div>`;
const conStato = async (page) => { await page.locator(".bar").evaluate((e, h) => e.insertAdjacentHTML("beforeend", h), STATO); await fermo(page); };
const posti = (page) => page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const q = e.getBoundingClientRect(); return { x: q.left, y: q.top, r: q.right, b: q.bottom }; };
  return { barra: r(".bar"), nav: r(".bar-nav"), nome: r(".bar-l"), comandi: r(".acts"), stato: r(".bar-stato"), lunga: !!document.querySelector(".bar.lunga"), largo: document.documentElement.scrollWidth, vw: innerWidth,
    dentro: [...document.querySelectorAll(".bar-stato>*, .bar-l>*:not(.sr)")].every((e) => { const q = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return q.left >= p.left - 0.5 && q.right <= p.right + 0.5; }) };
});

for (const w of [320, 360, 760, 900, 1000, 1001, 1440]) {
  test(`${w} px con lo stato: sempre in vista a destra, niente esce né si sovrappone`, async () => {
    for (const hash of ["", "#grande"]) {
      const { page, contesto, errori } = await apre(w, hash);
      await conStato(page);
      for (const titolo of ["Soci", LUNGO]) {
        for (const parole of [["Nuovo socio", "Scarica"], ["Nuovo socio", "Scarica", "Archivia"], []]) {
          await nome(page, titolo);
          await comandi(page, parole);
          const caso = `${hash} ${titolo.slice(0, 5)} + ${parole.length}`;
          const r = await posti(page);
          assert.equal(r.largo, r.vw, `${caso}: scorre di lato`);
          assert.ok(r.dentro, `${caso}: qualcosa esce dalla sua pillola`);
          assert.ok(r.stato && Math.abs(r.barra.r - 16 - r.stato.r) <= 1 && r.stato.y < 60, `${caso}: stato non in alto a destra`);
          assert.ok(separati(r.nav, r.stato) && separati(r.nome, r.stato), `${caso}: nome sullo stato`);
          if (titolo === LUNGO) assert.ok(r.nome.r - r.nome.x >= (hash && w < 360 ? 60 : 80), `${caso}: del nome resta ${r.nome.r - r.nome.x}`);
          if (!parole.length) continue;
          assert.ok(separati(r.comandi, r.stato) && separati(r.comandi, r.nav), `${caso}: comandi sopra`);
          if (w < 760) assert.ok(r.comandi.y > 400, `${caso}: comandi non in basso`);
          else if (w > 1000 && !r.lunga) assert.ok(Math.abs((r.comandi.x + r.comandi.r) / 2 - (r.barra.x + r.barra.r) / 2) <= 1, `${caso}: comandi non al centro`);
          else assert.ok(Math.abs(r.stato.x - 12 - r.comandi.r) <= 1, `${caso}: comandi non prima dello stato`);
        }
      }
      assert.deepEqual(errori, []);
      await contesto.close();
    }
  });
}

test("stato senza «acts»: a destra, col nome che cede", async () => {
  for (const w of [360, 900, 1440]) {
    const { page, contesto } = await apre(w);
    await page.locator(".acts").evaluate((e) => e.remove());
    await conStato(page);
    await nome(page, LUNGO + " " + LUNGO);
    const r = await posti(page);
    assert.ok(Math.abs(r.barra.r - 16 - r.stato.r) <= 1 && separati(r.nav, r.stato));
    assert.equal(r.stato.b - r.stato.y, 44);
    assert.ok(await page.locator(".bar-title").evaluate((e) => e.scrollWidth > e.clientWidth));
    await contesto.close();
  }
});

test("stato: stesso vetro degli altri gruppi, pieno con la trasparenza ridotta, col bordo in colori forzati", async () => {
  const vetro = async (page, sel) => stile(page, sel, ["backgroundColor", "backdropFilter", "boxShadow"]);
  const { page, contesto } = await apre(1440);
  await conStato(page);
  assert.deepEqual(await vetro(page, ".bar-stato"), await vetro(page, ".bar-l"));
  assert.deepEqual(await stile(page, ".bar-stato>.av", ["display"]), ["grid"], "le iniziali restano al centro del tondo");
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  await page.waitForTimeout(250);
  assert.deepEqual((await vetro(page, ".bar-stato")).slice(0, 2), [BIANCO, "none"]);
  await contesto.close();
  const forzati = await apre(1440, "", { forcedColors: "active" });
  await conStato(forzati.page);
  assert.deepEqual(await stile(forzati.page, ".bar-stato", ["borderTopStyle", "borderTopWidth"]), ["solid", "1px"]);
  await forzati.contesto.close();
});

test("passo in corso su un pulsante nero: la scritta si legge; aria-current fuori da passo non cambia il pulsante", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(900));
  await page.evaluate(() => { document.body.innerHTML = '<a class="btn nero passo" id="a" aria-current="step"><b>1</b>Dati</a><a class="btn nero" id="b" aria-current="step">Dati</a><button class="btn nero" id="c" aria-pressed="true">Dati</button><a class="btn nero" id="d">Dati</a>'; });
  const due = (id) => page.locator(id).evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
  assert.deepEqual(await due("#a"), [INCHIOSTRO, BIANCO]);
  assert.deepEqual(await due("#c"), [INCHIOSTRO, BIANCO]);
  assert.deepEqual(await due("#b"), await due("#d"));
  await contesto.close();
});

test("lo stato vuoto non lascia una pillola vuota, ma resta per i lettori di schermo", async () => {
  for (const opzioni of [{}, { forcedColors: "active" }]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1200, opzioni));
    await page.evaluate(() => { document.body.innerHTML = '<header class="bar"><div class="bar-nav"><div class="bar-l"><h1 class="bar-title">Soci</h1></div></div><div class="bar-stato"><span role="status"></span></div></header>'; });
    const g = page.locator(".bar-stato");
    assert.deepEqual(await g.evaluate((e) => [e.offsetWidth, e.offsetHeight, getComputedStyle(e).boxShadow, getComputedStyle(e.firstChild).display === "none"]), [0, 0, "none", false]);
    await g.evaluate((e) => { e.firstChild.textContent = "Salvato"; });
    assert.ok(await g.evaluate((e) => e.offsetWidth > 60 && e.offsetHeight >= 44));
    await contesto.close();
  }
});

// ---------- la barra fissa (header.bar.fissa) ----------
const fissa = async (larghezza, classi = "", { parole = ["Nuovo socio", "Archivia"], cerca = false, altro } = {}) => {
  const r = await apre(larghezza, "", altro);
  await r.page.evaluate(([classi, parole, cerca]) => {
    document.documentElement.className = classi;
    const barra = document.querySelector(".bar");
    barra.classList.add("fissa");
    barra.querySelector(".acts").innerHTML = parole.map((t, i) => `<button type="button" class="btn${i ? "" : " pri"}">${t}</button>`).join("");
    if (cerca) barra.querySelector(".acts").insertAdjacentHTML("beforebegin", '<div class="cerca"><input class="inp" type="search" aria-label="Cerca" placeholder="Cerca" value="Gdj"><button type="button" class="cerca-x" aria-label="Svuota">✕</button></div>');
    barra.insertAdjacentHTML("beforeend", '<div class="bar-stato"><span role="status">Salvato</span></div>');
  }, [classi, parole, cerca]);
  await fermo(r.page);
  await r.page.waitForTimeout(400); // il fondo di Indietro sfuma
  return r;
};
const scatole = (page) => page.evaluate(() => Object.fromEntries([".bar", ".bar-l", ".acts", ".bar-stato", ".cerca>.inp", ".cerca-x"].flatMap((s) => {
  const e = document.querySelector(s);
  if (!e) return [];
  const q = e.getBoundingClientRect();
  return [[s, { x: q.left, y: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }]];
})));

test("fissa: piena, attaccata in alto, alta un pulsante e 16, nome a sinistra, comandi e stato a destra", async () => {
  const stretta = parseFloat(require("../tokens.json").compatta["pulsante-altezza"].$value) + 16; // il pulsante e 8 sopra e sotto
  for (const [larghezza, classi, alta] of [[1440, "", 52], [1440, "compatta", stretta], [900, "compatta", stretta], [760, "compatta", stretta]]) {
    const { page, contesto } = await fissa(larghezza, classi);
    const dove = `${larghezza} «${classi}»`, q = await scatole(page), barra = q[".bar"];
    assert.deepEqual([barra.x, barra.y, barra.w, barra.h], [0, 0, larghezza, alta], dove);
    const rientro = await page.locator(".bar-l").evaluate((e) => parseFloat(getComputedStyle(e).paddingLeft));
    assert.equal(q[".bar-l"].x + rientro, 24, `${dove} la freccia sul margine`);
    assert.equal(q[".bar-stato"].r, larghezza - 24, `${dove} stato all'estremità`);
    assert.ok(q[".acts"].r <= q[".bar-stato"].x && q[".bar-stato"].x - q[".acts"].r <= 12, `${dove} comandi a destra`);
    assert.deepEqual(await stile(page, ".bar", ["backgroundColor", "borderBottomWidth", "borderBottomColor", "marginTop", "maxWidth"]), ["rgb(255, 255, 255)", "1px", "rgb(222, 218, 208)", "0px", "none"], dove);
    assert.equal(await page.locator(".bar").evaluate((e) => getComputedStyle(e, "::before").content), "none");
    for (const s of [".bar-l", ".acts", ".bar-stato"]) assert.deepEqual(await stile(page, s, ["backgroundColor", "boxShadow", "backdropFilter"]), ["rgba(0, 0, 0, 0)", "none", "none"], `${dove} ${s}`);
    // la pagina non scorre per colpa sua
    await page.evaluate(() => { [...document.body.children].forEach((e) => { if (!e.matches(".bar, script")) e.remove(); }); });
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0, `${dove} scorrimento in più`);
    await contesto.close();
  }
});

test("fissa a 760-1000 con tanti comandi e la ricerca: vanno a capo loro, niente si sovrappone", async () => {
  for (const larghezza of [760, 1000]) {
    const { page, contesto } = await fissa(larghezza, "compatta", { parole: CINQUE, cerca: true });
    await nome(page, LUNGO);
    const q = await scatole(page);
    const gruppi = [".bar-l", ".cerca>.inp", ".acts", ".bar-stato"];
    for (const [i, a] of gruppi.entries()) for (const b of gruppi.slice(i + 1)) assert.ok(separati(q[a], q[b]), `${larghezza}: ${a} su ${b}`);
    assert.ok(q[".acts"].h > 40, "i comandi vanno a capo");
    assert.ok(q[".bar-l"].w >= 100, `nome ${q[".bar-l"].w}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), larghezza);
    await contesto.close();
  }
});

test("fissa: la ricerca è su velo senza ombra e non alza la barra; pannello e scroll-padding la contano", async () => {
  for (const [classi, alta] of [["", 36], ["compatta", parseFloat(require("../tokens.json").compatta["campo-altezza"].$value)]]) {
    const { page, contesto } = await fissa(1440, classi, { cerca: true });
    const q = await scatole(page);
    const attesa = classi ? alta + 16 : 52;
    assert.deepEqual([q[".bar"].h, q[".cerca>.inp"].h, q[".cerca-x"].h], [attesa, alta, alta], classi);
    assert.deepEqual(await stile(page, ".cerca>.inp", ["backgroundColor", "boxShadow"]), ["rgb(239, 237, 231)", "none"]);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingTop), `${attesa + 24}px`);
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div style="display:flex;min-height:3000px"><aside class="pannello">x</aside></div>'));
    await page.evaluate(() => scrollTo(0, 1500));
    await fermo(page);
    const [barra, pannello] = await page.evaluate(() => [document.querySelector(".bar").getBoundingClientRect(), document.querySelector(".pannello").getBoundingClientRect()].map((r) => [r.top, r.bottom]));
    assert.equal(barra[0], 0, "resta attaccata scorrendo");
    assert.equal(pannello[0] - barra[1], 24, "il pannello sta sotto la barra");
    await contesto.close();
  }
});

test("fissa sotto i 760: è la barra di sempre, e la ricerca non stringe Indietro", async () => {
  for (const larghezza of [759, 390]) {
    const { page, contesto } = await fissa(larghezza);
    const con = await scatole(page), stileCon = await stile(page, ".bar-l", ["backgroundColor", "boxShadow"]);
    await page.locator(".bar").evaluate((e) => e.classList.remove("fissa"));
    await fermo(page);
    await page.waitForTimeout(400);
    assert.deepEqual(await scatole(page), con, `${larghezza}`);
    assert.deepEqual(await stile(page, ".bar-l", ["backgroundColor", "boxShadow"]), stileCon);
    await contesto.close();
  }
  const { page, contesto } = await fissa(360, "", { cerca: true });
  await nome(page, "Soci");
  const q = await scatole(page);
  assert.ok(q[".bar-l"].w >= 44 && q[".cerca>.inp"].w >= 120, `${q[".bar-l"].w} e ${q[".cerca>.inp"].w}`);
  assert.equal(await page.locator(".bar-title").evaluate((e) => e.scrollWidth - e.clientWidth), 0, "un nome corto non si tronca");
  assert.ok(separati(q[".bar-l"], q[".cerca>.inp"]));
  await contesto.close();
});

test("la ricerca nella barra, a pagina scorsa: fuoco e scrittura non muovono la pagina", async () => {
  for (const larghezza of [759, 760, 1200]) for (const galleggiante of [false, true]) {
    const { page, contesto } = await fissa(larghezza, "compatta", { cerca: true });
    if (galleggiante) await page.locator(".bar").evaluate((e) => e.classList.remove("fissa"));
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div style="height:4000px"></div>'));
    await page.evaluate(() => scrollTo(0, 1500));
    await fermo(page);
    await page.evaluate(() => document.querySelector(".cerca>.inp").focus());
    await page.keyboard.type("soci");
    await fermo(page);
    assert.equal(await page.evaluate(() => scrollY), 1500, `${larghezza} ${galleggiante ? "galleggiante" : "fissa"}`);
    await contesto.close();
  }
});

test("fissa con la zona sicura in alto: il pannello resta a 24 dalla barra", async () => {
  for (const sopra of [0, 40]) {
    const { page, contesto } = await fissa(1024, "compatta");
    const cdp = await contesto.newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: sopra } });
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div style="display:flex;height:3000px"><aside class="pannello">x</aside></div>'));
    await fermo(page);
    await page.evaluate(() => scrollTo(0, 2000));
    await fermo(page);
    const [barra, pannello] = await page.evaluate(() => [".bar", ".pannello"].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [r.top, r.bottom]));
    assert.deepEqual([barra[1], pannello[0] - barra[1]], [48 + sopra, 24]);
    await contesto.close();
  }
});

test("fissa con lo stato vuoto: i comandi arrivano al margine", async () => {
  const { page, contesto } = await fissa(1200, "compatta");
  await page.evaluate(() => { document.querySelector(".bar-stato>span").textContent = ""; });
  await fermo(page);
  assert.equal((await scatole(page))[".acts"].r, 1200 - 24);
  await contesto.close();
});

test("il margine della barra non fa scorrere la pagina; un body flex o griglia dell'app resta com'è", async () => {
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await apre(larghezza);
    await page.evaluate(() => { document.querySelector("main").innerHTML = "uno"; });
    await fermo(page);
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, getComputedStyle(document.body).display, document.querySelector(".bar").getBoundingClientRect().top]), [0, "flow-root", 12], `${larghezza}`);
    for (const display of ["flex", "grid"]) {
      await page.evaluate((d) => { document.head.insertAdjacentHTML("beforeend", `<style>body{display:${d}}</style>`); }, display);
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).display), display);
    }
    await contesto.close();
  }
});

test("con lo stato il nome tiene 160 invece di 240: fra 760 e 794 i comandi restano su una riga", async () => {
  const ic = (n) => `<svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#${n}"/></svg>`;
  const stato = `<div class="bar-stato"><span role="status">${ic("check")}Salvato</span><span class="av">L</span></div>`;
  const acts = `<a class="btn passo" href="#su" aria-current="step"><b>1</b>Impagina</a><a class="btn passo" href="#su"><b>2</b>Esporta</a><a class="btn pri" href="#su">Esporta PDF ${ic("arrow-right")}</a>`;
  for (const larghezza of [760, 794, 1100]) {
    const { page, contesto } = await apre(larghezza, "#compatta");
    await page.evaluate(([stato, acts]) => {
      document.querySelector(".acts").innerHTML = acts;
      document.querySelector(".bar").insertAdjacentHTML("beforeend", stato);
    }, [stato, acts]);
    await nome(page, "Sardegna, settembre");
    const r = await rettangoli(page), s = await page.locator(".bar-stato").evaluate((e) => e.getBoundingClientRect().left);
    assert.equal(r.comandi.h, 44, `${larghezza}: comandi su più righe`);
    assert.ok(separati(r.nome, r.comandi) && r.comandi.r <= s, `${larghezza}: si sovrappongono`);
    assert.equal(r.largo, r.vw);
    await nome(page, LUNGO); // il nome cede, ma non sotto il suo posto
    const l = await rettangoli(page);
    assert.ok(l.nav.w >= 160 - 0.5 && l.comandi.h === 44, `${larghezza}: nome ${l.nav.w}, comandi ${l.comandi.h}`);
    assert.equal(await page.locator(".bar").evaluate((e) => e.classList.contains("lunga")), true);
    await contesto.close();
  }
});

test("senza stato il nome tiene ancora 240", async () => {
  const { page, contesto } = await apre(760);
  await comandi(page, CINQUE);
  await nome(page, LUNGO);
  assert.match(await page.locator(".bar").evaluate((e) => getComputedStyle(e).gridTemplateColumns), /^2[4-9]\d(\.\d+)?px /);
  await contesto.close();
});

test("fissa sotto i 760 senza ricerca: il nome è largo come nella barra di sempre; con la ricerca, al più mezza barra; da 760 niente cambia", async () => {
  const larghi = (page) => page.evaluate(() => [".bar", ".bar-nav", ".bar-title"].map((s) => document.querySelector(s).getBoundingClientRect().width));
  for (const larghezza of [320, 360, 390, 430]) for (const stato of [false, true]) {
    const { page, contesto } = await apre(larghezza);
    await comandi(page, ["Avanti"]);
    if (stato) await page.locator(".bar").evaluate((b) => b.insertAdjacentHTML("beforeend", '<div class="bar-stato"><span role="status">Salvato</span></div>'));
    await nome(page, "Vacanze in montagna 2026");
    const normale = await larghi(page);
    await page.locator(".bar").evaluate((b) => b.classList.add("fissa"));
    await fermo(page);
    assert.deepEqual(await larghi(page), normale, `${larghezza}, stato ${stato}`);
    if (!stato) {
      await page.locator(".acts").evaluate((a) => a.insertAdjacentHTML("beforebegin", '<div class="cerca"><input class="inp" type="search" aria-label="Cerca"></div>'));
      await fermo(page);
      const [barra, nav] = await larghi(page);
      assert.ok(nav <= barra / 2 + 0.5, `${larghezza} con la ricerca: ${nav} di ${barra}`);
      await page.locator(".cerca").evaluate((c) => { c.hidden = true; c.style.display = "none"; });
      await fermo(page);
      assert.deepEqual(await larghi(page), normale, `${larghezza}, ricerca nascosta`);
    }
    await contesto.close();
  }
  for (const cerca of [false, true]) {
    const { page, contesto } = await fissa(760, "", { cerca });
    assert.deepEqual(await stile(page, ".bar-nav", ["flexGrow", "flexShrink", "flexBasis", "maxWidth"]), ["1", "1", "160px", "100%"], `760, ricerca ${cerca}`);
    await contesto.close();
  }
});

test("a ogni testo nuovo il figlio di bar-stato commuta data-mosso, una volta sola per consegna", async () => {
  const { page, contesto, errori } = await apre(1440);
  await page.locator(".bar").evaluate((b) => b.insertAdjacentHTML("beforeend", '<div class="bar-stato"><span role="status"></span></div>'));
  const figlio = page.locator(".bar-stato>span");
  const mosso = () => figlio.evaluate((s) => s.hasAttribute("data-mosso"));
  assert.equal(await mosso(), false, "un figlio intero che arriva non conta");
  const passi = [
    (s) => { s.textContent = "Salvo"; },
    (s) => { s.textContent = "Salvato"; },
    (s) => { s.firstChild.data = "Fatto"; },
    (s) => { s.textContent = ""; },
    (s) => { s.innerHTML = "<b></b>"; },
    (s) => { s.firstChild.textContent = "più in basso"; },
    (s) => { s.textContent = "due"; s.append(" modifiche"); },
  ];
  for (const [i, passo] of passi.entries()) {
    await figlio.evaluate(passo);
    assert.equal(await mosso(), i % 2 === 0, `passo ${i}`);
  }
  assert.deepEqual(errori, []);
  await contesto.close();
});

// ---------- doppio clic o tocco fra due schermate: la barra resta, i comandi cambiano sotto il dito ----------
for (const [come, larghezza] of [["clic", 1440], ["tocco", 390], ["tocco senza conteggio", 390]]) {
  test(`doppio ${come}: nella barra il secondo preme solo un comando che c'era, o col nome di quello premuto`, async () => {
    const { page, contesto, errori } = await apre(larghezza);
    if (come.endsWith("conteggio")) await senzaConteggio(page);
    // ciò che arriva all'app, col nome che ha in quel momento
    await page.evaluate(() => document.addEventListener("click", (e) => { const c = e.target.closest("a,button"); if (c) window.premuti.push(c.textContent); }, true));
    const dito = larghezza < 760;
    const colpo = ([x, y]) => (dito ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    const doppio = async (p) => {
      if (!dito) return page.mouse.dblclick(...p);
      await colpo(p);
      await page.waitForTimeout(100);
      await colpo(p);
    };
    const premuti = () => page.evaluate(() => window.premuti);
    const posto = async (sel, fx = 0.5) => { const r = await page.locator(sel).boundingBox(); return [r.x + r.width * fx, r.y + r.height / 2]; };
    const bottone = (t, altro = "") => `<button type="button" class="btn" ${altro}>${t}</button>`;
    // una schermata nuova: questi comandi, e cosa fa l'app quando si preme il primo. Torna il centro del primo
    const scena = async (html, app) => {
      await page.waitForTimeout(550); // il gesto di prima è finito
      await page.locator(".acts").evaluate((a, html) => { a.innerHTML = html; window.premuti = []; }, html);
      await fermo(page);
      if (app) await page.locator(".acts>.btn").first().evaluate(app);
      return posto((await page.locator("#sopra").count()) ? "#sopra" : ".acts>.btn:first-child");
    };

    let p = await scena(bottone("Avanti"), (b) => { b.onclick = () => { b.outerHTML = '<button type="button" class="btn">Elimina</button>'; }; });
    await doppio(p);
    if (dito) await colpo(p); // il terzo conta ancora da dove si è partiti
    assert.deepEqual(await premuti(), ["Avanti"], "nodo nuovo");
    await page.locator(".acts>.btn").focus();
    await page.keyboard.press("Enter");
    assert.deepEqual(await premuti(), ["Avanti", "Elimina"], "la tastiera vale sempre");
    await page.waitForTimeout(550);
    await colpo(p);
    assert.deepEqual(await premuti(), ["Avanti", "Elimina", "Elimina"], "passato mezzo secondo vale");

    p = await scena(bottone("Avanti") + bottone("Elimina", "hidden"), (b) => { b.onclick = () => { b.hidden = true; b.nextElementSibling.hidden = false; }; });
    await doppio(p);
    assert.deepEqual(await premuti(), ["Avanti"], "hidden scambiati");

    p = await scena(bottone("Avanti"), (b) => { b.onclick = () => { b.textContent = "Elimina"; }; });
    await doppio(p);
    assert.deepEqual(await premuti(), ["Avanti"], "parola cambiata");

    p = await scena(bottone("Avanti"), (b) => { b.onclick = () => { b.parentNode.innerHTML = b.outerHTML; }; });
    await doppio(p);
    assert.deepEqual(await premuti(), ["Avanti", "Avanti"], "i comandi riscritti uguali");
    p = await scena(bottone("Avanti"), (b) => { b.onclick = () => { const barra = b.closest(".bar"); barra.outerHTML = barra.outerHTML; }; });
    await doppio(p);
    assert.deepEqual(await premuti(), ["Avanti", "Avanti"], "la barra riscritta uguale è lo stesso posto");

    // il comando di prima sparisce e il suo vicino, che c'era già, gli scivola sotto
    await page.locator(".bar").evaluate((b) => b.classList.add("fissa"));
    p = await scena(bottone("Elimina tutte le fotografie") + bottone("Fine"));
    p = await posto(".acts>.btn:last-child", dito ? 0.1 : 0.9); // al telefono la pillola resta al centro: ne copre l'inizio
    await page.locator(".acts>.btn").last().evaluate((b) => { b.onclick = () => { b.hidden = true; }; });
    await doppio(p);
    assert.deepEqual(await premuti(), ["Fine"], "scivolato");
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest(".btn")?.textContent, p), "Elimina tutte le fotografie", "sotto il puntatore c'è l'altro");
    await page.locator(".bar").evaluate((b) => b.classList.remove("fissa"));

    p = await scena(bottone("Annulla (9)"), (b) => { let n = 9; b.onclick = () => { b.textContent = `Annulla (${--n})`; }; });
    for (let i = 1; i <= 4; i++) {
      if (dito) await colpo(p);
      else { await page.mouse.move(...p); await page.mouse.down({ clickCount: i }); await page.mouse.up({ clickCount: i }); }
      await page.waitForTimeout(100);
    }
    assert.deepEqual(await premuti(), ["Annulla (9)", "Annulla (8)", "Annulla (7)", "Annulla (6)"], "il conto nel nome non lo ferma");

    p = await scena(bottone("Avanti"), (b) => { b.onclick = () => { b.outerHTML = '<label class="btn"><input type="checkbox" hidden>Elimina</label>'; }; });
    await doppio(p);
    assert.equal(await page.locator(".acts input").isChecked(), false, "un comando fatto con label");

    if (!dito) {
      // il primo clic si perde: l'app riscrive la barra quando il campo lascia il fuoco. Il secondo vale
      p = await scena(bottone("Salva"));
      await page.evaluate(() => {
        document.body.insertAdjacentHTML("beforeend", '<input id="campo" style="position:fixed;left:20px;top:400px">');
        document.getElementById("campo").onchange = () => { const a = document.querySelector(".acts"); a.innerHTML = a.innerHTML; };
      });
      await page.locator("#campo").click();
      await page.keyboard.type("x");
      await doppio(p);
      assert.deepEqual(await premuti(), ["Salva"], "primo clic perso");
      await page.locator("#campo").evaluate((c) => c.remove());
    }

    p = await scena(bottone("Elimina", 'data-conferma="Sì, elimina"'));
    await doppio(p);
    assert.deepEqual(await premuti(), [], "conferma: il doppio arma e basta");
    assert.equal(await page.locator(".acts>.btn.conferma").count(), 1);
    await page.waitForTimeout(550);
    await colpo(p);
    assert.deepEqual(await premuti(), ["Elimina"], "conferma");

    // una riga della pagina fa comparire un comando della barra sotto il dito
    p = await scena(bottone("Apri", "hidden"), (b) => {
      b.hidden = false;
      const r = b.getBoundingClientRect();
      b.hidden = true;
      document.body.insertAdjacentHTML("beforeend", `<a id="sopra" href="#su" style="position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:999">Riga</a>`);
      document.getElementById("sopra").onclick = (e) => { e.preventDefault(); e.target.remove(); b.hidden = false; };
    });
    await doppio(p);
    assert.deepEqual(await premuti(), ["Riga"], "dalla pagina alla barra");

    if (dito) {
      p = await scena(bottone("Indietro") + bottone("Avanti"));
      const a = await posto(".acts>.btn:first-child", 1), b = await posto(".acts>.btn:last-child", 0);
      a[0] -= 4;
      b[0] += 4;
      assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) < 30, `vicini: ${a} ${b}`);
      await colpo(a);
      await page.waitForTimeout(100);
      await colpo(b);
      assert.deepEqual(await premuti(), ["Indietro", "Avanti"], "due comandi vicini che c'erano già");

      // il comando della pillola in basso sparisce e scopre una riga
      p = await scena(bottone("Salva"), (b) => { b.onclick = () => { b.hidden = true; }; });
      await doppio(p);
      assert.deepEqual(await premuti(), ["Salva"], "la riga scoperta non si preme");
      assert.match(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest("a").id, p), /^r\d+$/);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

test("una prima .bar nascosta non azzera --barra-alta della barra visibile", async () => {
  const { page, contesto } = await apre(1440);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("afterbegin", '<header class="bar fissa" hidden><div class="bar-nav"><div class="bar-l"><span class="bar-title">Nascosta</span></div></div></header>');
  });
  await fermo(page);
  const barraAlta = await page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue("--barra-alta")));
  assert.ok(barraAlta >= 44, `barraAlta=${barraAlta}`);
  await contesto.close();
});

const barraAlta = (page) => page.evaluate(() => document.documentElement.style.getPropertyValue("--barra-alta"));

test("l'unica barra nascosta: --barra-alta torna a 0px, e poi alla sua misura", async () => {
  const { page, contesto } = await apre(1440);
  const prima = await barraAlta(page);
  assert.ok(parseFloat(prima) >= 44, prima);
  for (const [nascosta, attesa] of [[true, "0px"], [false, prima]]) {
    await page.locator(".bar").evaluate((b, n) => { b.hidden = n; }, nascosta);
    await fermo(page);
    assert.equal(await barraAlta(page), attesa, `hidden ${nascosta}`);
  }
  await contesto.close();
});

test("1440: disarmata la conferma la barra si rimisura, col nome cambiato intanto", async () => {
  const { page, contesto, errori } = await apre(1440);
  await page.locator(".acts").evaluate((e) => { e.innerHTML = '<button type="button" class="btn pericolo" data-conferma="Sicuro?">Elimina</button>'; });
  await nome(page, "Soci");
  await page.locator(".acts .btn").click();
  await nome(page, LUNGO);
  assert.equal(await page.locator(".bar.lunga").count(), 0, "armata non si riordina");
  await page.keyboard.press("Escape");
  await fermo(page);
  assert.deepEqual([await page.locator(".conferma").count(), await page.locator(".bar.lunga").count()], [0, 1]);
  assert.deepEqual(errori, []);
  await contesto.close();
});
