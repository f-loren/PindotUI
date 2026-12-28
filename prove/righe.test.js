// La scheda a righe: altezze e separatori, pressione e fuoco, date e importi, dati peggiori.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/righe.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const pagina = (larghezza, hash = "", altro) => apri(amb.browser, amb.url(PAGINA + hash), misure(larghezza, altro));
const fondo = (riga) => riga.evaluate((e) => getComputedStyle(e).backgroundColor);
const RIPOSO = "rgba(0, 0, 0, 0)";

test("righe alte almeno 56, separate da un filo fra l'una e l'altra", async () => {
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await pagina(larghezza);
    const righe = await page.locator(".card :is(.trow,.srow,.drow)").evaluateAll((l) => l.map((e) => {
      const r = e.parentElement.matches("form") ? e.parentElement : e; // in un modulo il filo sta sul modulo
      return { alta: e.offsetHeight, prima: r === r.parentElement.firstElementChild, filo: getComputedStyle(r).borderTopWidth };
    }));
    assert.ok(righe.length >= 12);
    for (const r of righe) {
      assert.ok(r.alta >= 56, `riga alta ${r.alta}`);
      assert.equal(r.filo, r.prima ? "0px" : "1px");
    }
    await contesto.close();
  }
});

test("righe dentro i moduli: filo fra un modulo e l'altro, angoli della scheda anche col campo nascosto", async () => {
  const { page, contesto } = await pagina(1440);
  const scheda = page.locator(".card:has(>form)");
  const fili = () => scheda.evaluate((c) => [...c.children].map((e) => `${e.tagName} ${getComputedStyle(e).borderTopWidth}`));
  assert.deepEqual(await fili(), ["FORM 0px", "FORM 1px", "A 1px"]);
  await scheda.locator(":scope>a").evaluate((e) => e.remove()); // l'ultima riga è un modulo
  const angoli = await scheda.locator("button.trow").evaluateAll((l) => l.map((e) => { const s = getComputedStyle(e); return `${s.borderTopLeftRadius} ${s.borderBottomLeftRadius}`; }));
  assert.equal(await scheda.locator("form>input[type=hidden]:first-child").count(), 2);
  assert.deepEqual(angoli, ["20px 0px", "0px 20px"]);
  await contesto.close();
});

test("la riga che si tocca non contiene altri comandi", async () => {
  const { page, contesto } = await pagina(390);
  assert.ok(await page.locator("button.trow").count() && await page.locator("a.trow").count());
  assert.equal(await page.locator(".trow :is(a,button,input,select,label)").count(), 0);
  await contesto.close();
});

test("premuta si vede, col mouse e sul telefono; dopo il tocco non resta scurita", async () => {
  for (const sel of ["a.trow", "button.trow"]) {
    const m = await pagina(1440);
    const riga = m.page.locator(sel).first();
    await riga.hover();
    await m.page.waitForTimeout(250);
    const sopra = await fondo(riga);
    assert.notEqual(sopra, RIPOSO, `${sel}: col mouse sopra`);
    await m.page.mouse.down();
    const premuta = await fondo(riga);
    assert.ok(premuta !== sopra && premuta !== RIPOSO, `${sel}: premuta col mouse ${premuta}`);
    await m.page.mouse.up();
    await m.contesto.close();

    // contesto da telefono: la regola del passaggio non vale, la pressione sì. La pressione vera col dito
    // il Chromium senza schermo non la sa fare: si prova che :active non dipende dal mouse.
    const d = await pagina(390);
    const toccata = d.page.locator(sel).first();
    await toccata.hover();
    await d.page.waitForTimeout(250);
    assert.equal(await fondo(toccata), RIPOSO, `${sel}: col dito il passaggio non deve colorare`);
    await d.page.mouse.down();
    assert.equal(await fondo(toccata), premuta, `${sel}: premuta sul telefono`);
    await d.page.mouse.move(0, 0);
    await d.page.mouse.up();
    await toccata.tap();
    await d.page.waitForTimeout(400);
    assert.equal(await fondo(toccata), RIPOSO, `${sel}: resta scurita dopo il tocco`);
    await d.contesto.close();
  }
});

test("l'anello del fuoco sta dentro la scheda e ne segue gli angoli", async () => {
  const { page, contesto } = await pagina(1440);
  const scheda = page.locator(".card").first();
  await page.keyboard.press("Tab");
  const n = await scheda.locator(".trow").count();
  for (let i = 0; i < n; i++) {
    const s = await page.evaluate(() => {
      const e = document.activeElement, c = getComputedStyle(e);
      return { riga: e.matches(".trow"), stile: c.outlineStyle, fuori: parseFloat(c.outlineOffset) + parseFloat(c.outlineWidth), angoli: [c.borderTopLeftRadius, c.borderBottomLeftRadius] };
    });
    assert.ok(s.riga && s.stile !== "none");
    assert.ok(s.fuori <= 0, `l'anello esce dalla riga di ${s.fuori} px e la scheda lo taglia`);
    assert.deepEqual(s.angoli, [i === 0 ? "20px" : "0px", i === n - 1 ? "20px" : "0px"]);
    await page.keyboard.press("Tab");
  }
  await contesto.close();
});

test("importi a destra, cifre tabellari, meno vero; quelli normali stanno accanto al testo", async () => {
  const { page, contesto } = await pagina(390);
  const righe = await page.locator(".card:has(>.srow)").first().locator(".srow").evaluateAll((l) => l.map((e) => {
    const a = e.querySelector(".srow-a"), tx = e.querySelector(".srow-tx").getBoundingClientRect(), r = a.getBoundingClientRect();
    return { margine: e.getBoundingClientRect().right - r.right, padding: parseFloat(getComputedStyle(e).paddingRight), accanto: r.left >= tx.right && r.top < tx.top + 10, cifre: getComputedStyle(a).fontVariantNumeric };
  }));
  assert.equal(righe.length, 3);
  for (const r of righe) {
    assert.ok(Math.abs(r.margine - r.padding) < 1, `importo non a destra: ${r.margine}`);
    assert.ok(r.accanto, "importo normale sotto il testo");
    assert.match(r.cifre, /tabular-nums/);
  }
  const testi = await page.locator(".srow-a").allTextContents();
  assert.ok(testi.some((t) => t.startsWith("−")));
  assert.deepEqual(testi.filter((t) => t.startsWith("-")), []);
  await contesto.close();
});

test("la riga-pulsante è larga quanto la scheda col testo a sinistra; nomi e importi in 500", async () => {
  const { page, contesto } = await pagina(1440);
  const pulsanti = await page.locator("button.trow").evaluateAll((l) => l.map((e) => [e.closest(".card").clientWidth - e.offsetWidth, getComputedStyle(e).textAlign]));
  assert.ok(pulsanti.length >= 3);
  for (const p of pulsanti) assert.deepEqual(p, [0, "left"]);
  assert.deepEqual([...new Set(await page.locator(".trow-t,.srow-t,.srow-a").evaluateAll((l) => l.map((e) => getComputedStyle(e).fontWeight)))], ["500"]);
  await contesto.close();
});

test("un importo scritto con spazi normali non va a capo, nemmeno in una scheda stretta", async () => {
  const { page, contesto } = await pagina(360);
  const righe = await page.locator(".card:has(>.srow)").first().evaluate((c) => {
    c.style.width = `${c.offsetWidth / 2}px`;
    const a = c.querySelector(".srow-a");
    a.textContent = "1 284 567 890,45 €";
    return Math.round(a.offsetHeight / parseFloat(getComputedStyle(a).lineHeight));
  });
  assert.equal(righe, 1);
  await contesto.close();
});

test("date con e senza l'anno: i testi partono dallo stesso punto", async () => {
  for (const [larghezza, hash] of [[360, ""], [360, "#grande"], [1440, ""], [1440, "#grande"]]) {
    const { page, contesto } = await pagina(larghezza, hash);
    // anche la data più larga che si scrive in italiano
    await page.locator(".srighe:not(.brevi) .srow-d").first().evaluate((e) => { e.textContent = "30 mag 2028"; });
    const inizi = await page.locator(".srighe:not(.brevi) .srow-tx").evaluateAll((l) => l.map((e) => e.getBoundingClientRect().left));
    assert.equal(new Set(inizi.map((x) => x.toFixed(1))).size, 1, `${larghezza}${hash}: ${inizi}`);
    await contesto.close();
  }
});

test("riga con comandi: sul telefono largo i pulsanti stanno sotto il testo, non lo stringono", async () => {
  for (const larghezza of [390, 412]) {
    const { page, contesto } = await pagina(larghezza);
    const r = await page.locator(".drow").first().evaluate((e) => ({ testo: e.querySelector(".drow-t").getBoundingClientRect().bottom, comandi: e.querySelector(".drow-b").getBoundingClientRect().top }));
    assert.ok(r.comandi >= r.testo, `${larghezza}: comandi accanto al testo`);
    await contesto.close();
  }
});

test("nomi lunghissimi e importi enormi: niente esce dalla scheda e l'importo resta intero", async () => {
  for (const hash of ["", "#grande"]) {
    const { page, contesto } = await pagina(360, hash);
    const r = await page.evaluate(() => {
      const fuori = [...document.querySelectorAll(".card *:not(use)")].filter((e) => {
        const c = e.closest(".card").getBoundingClientRect(), b = e.getBoundingClientRect();
        return b.width && (b.right > c.right + 0.5 || b.left < c.left - 0.5);
      }).map((e) => e.outerHTML.slice(0, 80));
      const spezzati = [...document.querySelectorAll(".srow-a")].filter((e) => e.offsetHeight > 1.5 * parseFloat(getComputedStyle(e).lineHeight)).length;
      // la riga non deve ridurre il testo a una colonnina
      // sotto i 520, con «stati», srow-tx non ha una scatola sua: si misura il nome
      const strette = [...document.querySelectorAll(".srow-tx,.trow-tx,.drow-t,.stati .srow-t")].filter((e) => getComputedStyle(e).display !== "contents" && e.offsetWidth < 90).map((e) => e.textContent.trim().slice(0, 30));
      return { fuori, spezzati, strette, largo: document.documentElement.scrollWidth };
    });
    assert.deepEqual(r, { fuori: [], spezzati: 0, strette: [], largo: 360 }, hash);
    await contesto.close();
  }
});

test("data e importo: una parola comune non si spezza, è l'importo che scende", async () => {
  for (const [larghezza, hash] of [[360, ""], [390, ""], [360, "#grande"], [390, "#grande"]]) {
    const { page, contesto } = await pagina(larghezza, hash);
    const male = await page.evaluate(() => {
      const out = [];
      for (const scheda of document.querySelectorAll(".card:has(.srow)")) {
        const riga = scheda.querySelector(".srow");
        for (const nome of ["Tesseramento", "Abbonamento", "Assicurazione", "Manutenzione"]) {
          for (const importo of ["40,00 €", "−86,50 €", "−1.250,00 €"]) {
            for (const [sel, testo] of [[".srow-t", nome], [".srow-s", nome]]) {
              const el = riga.querySelector(sel);
              if (!el) continue;
              const era = el.textContent, a = riga.querySelector(".srow-a"), aEra = a.textContent;
              el.textContent = testo;
              a.textContent = importo;
              const range = document.createRange();
              range.selectNodeContents(el);
              if (range.getClientRects().length > 1) out.push(`${sel} ${testo} ${importo}`);
              el.textContent = era;
              a.textContent = aEra;
            }
          }
        }
      }
      return out;
    });
    assert.deepEqual(male, [], `${larghezza}${hash}`);
    await contesto.close();
  }
});

// ---------- righe col ⋯, date corte, collegamento steso ----------
const ic = (nome) => `<svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#${nome}"/></svg>`;
const punti = (id) => `<button type="button" class="riga-menu" popovertarget="${id}" aria-label="Azioni" aria-haspopup="menu">${ic("ellipsis")}</button>`;
const menuDi = (id) => `<dialog class="menu" id="${id}" popover aria-label="Azioni"><button type="button" class="menu-v">Modifica</button></dialog>`;
const banco = async (html, larghezza = 390, hash = "", altro) => {
  const r = await pagina(larghezza, hash, altro);
  await r.page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, html);
  await r.page.waitForTimeout(100);
  return r;
};
const rett = (page, sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });

test("drow con etichetta e ⋯: il ⋯ resta accanto al testo e il testo si stringe", async () => {
  for (const larghezza of [360, 390]) {
    for (const hash of ["", "#grande"]) {
      for (const testo of [`<div class="drow-t" id="t"><strong>Kodak Portra 400 · C‑41 della casa</strong></div>`, `<span class="trow-tx" id="t"><span class="trow-t">Kodak Portra 400 · C‑41 della casa</span></span>`]) {
        const { page, contesto } = await banco(`<div class="card"><div class="drow">${testo}<span class="pill" id="p">Gruppo</span>${punti("m")}</div></div>${menuDi("m")}`, larghezza, hash);
        const [t, p, m] = [await rett(page, "#t"), await rett(page, "#p"), await rett(page, ".riga-menu")];
        const caso = `${larghezza}${hash}`;
        assert.ok(t.r <= p.x && p.r <= m.x && m.y < t.b && m.b > t.y, `${caso}: a capo ${JSON.stringify({ t, p, m })}`);
        await contesto.close();
      }
    }
  }
});

test("stati al telefono: l'etichetta comincia dove comincia il nome, anche con nomi lunghi e il ⋯", async () => {
  for (const larghezza of [320, 360, 390]) {
    for (const hash of ["", "#grande"]) {
      for (const [classe, data, lungo] of [["", "30 mag 2025", "Raccolta interprovinciale"], ["brevi ", "30 mag", "Coordinamento interprovinciale"]]) {
        for (const menu of ["", punti("m")]) {
          const riga = (nome) => `<div class="srow"><span class="srow-d">${data}</span><span class="srow-tx"><span class="srow-t">${nome}</span><span class="pill tinta-arancio">In attesa di bonifico</span></span><span class="srow-a">40,00&nbsp;€</span>${menu}</div>`;
          const { page, contesto } = await banco(`<div class="card srighe ${classe}stati">${riga("Ada Ferri")}${riga(lungo)}</div>${menuDi("m")}`, larghezza, hash);
          const x = await page.locator(".srow").evaluateAll((l) => l.flatMap((r) => [".srow-t", ".pill"].map((s) => Math.round(r.querySelector(s).getBoundingClientRect().left))));
          assert.equal(new Set(x).size, 1, `${larghezza}${hash} ${classe}${menu && "⋯"}: ${x}`);
          await contesto.close();
        }
      }
    }
  }
});

test("srow col ⋯: al centro della riga, senza spazio in più sopra il testo", async () => {
  for (const larghezza of [360, 390, 1440]) {
    for (const [dentro, amm] of [["", ""], [`<span class="srow-s">EI 400 · Tu</span>`, ""], ["", `<span class="srow-a">1.284.567,45&nbsp;€</span>`]]) {
      const { page, contesto } = await banco(`<div class="card"><div class="srow" id="riga"><span class="srow-d">22 dic</span><span class="srow-tx" id="t"><span class="srow-t">Ilford HP5</span>${dentro}</span>${amm}${punti("m")}</div></div>${menuDi("m")}`, larghezza);
      const [r, t, m] = [await rett(page, "#riga"), await rett(page, "#t"), await rett(page, ".riga-menu")];
      const sopra = await page.locator("#riga").evaluate((e) => parseFloat(getComputedStyle(e).paddingTop));
      const caso = `${larghezza} ${dentro ? "due righe" : "una"}${amm ? " importo" : ""}`;
      assert.ok(Math.abs((m.y + m.b) / 2 - (r.y + r.b) / 2) <= 1, `${caso}: non al centro`);
      assert.ok(Math.abs(t.y - r.y - sopra) <= 1, `${caso}: spazio sopra il testo ${t.y - r.y}`);
      assert.ok(m.w >= 44 && m.h >= 44 && m.y >= r.y && m.b <= r.b && m.r <= r.r, caso);
      assert.ok(t.r <= m.x, `${caso}: il testo sta sotto il ⋯`);
      if (amm) assert.ok((await rett(page, ".srow-a")).r <= m.x, `${caso}: l'importo sta sotto il ⋯`);
      await contesto.close();
    }
  }
});

test("srighe.brevi: la colonna si stringe e ogni data corta sta su una riga; senza la classe come prima", async () => {
  const riga = (d) => `<div class="srow"><span class="srow-d">${d}</span><span class="srow-tx"><span class="srow-t">Voce</span></span></div>`;
  const date = ["22 dic", "30 mag", "28 nov", "10 mag", "20 mag"].map(riga).join("");
  for (const hash of ["", "#grande"]) {
    const { page, contesto } = await banco(`<div class="card srighe brevi" id="b">${date}</div><div class="card"><div class="srighe" id="l">${date}</div></div>`, 360, hash);
    const colonna = (id) => page.locator(`#${id} .srow`).evaluateAll((l) => l.map((e) => {
      const d = e.querySelector(".srow-d");
      return { larga: d.offsetWidth, alta: d.offsetHeight, testo: e.querySelector(".srow-tx").offsetLeft };
    }));
    const [b, l] = [await colonna("b"), await colonna("l")];
    assert.ok(b[0].larga < l[0].larga, `${hash}: ${b[0].larga} contro ${l[0].larga}`);
    assert.equal(new Set(b.map((x) => x.testo)).size, 1, `${hash}: testi non allineati`);
    assert.equal(new Set(b.map((x) => x.larga)).size, 1);
    assert.equal(new Set(b.map((x) => x.alta)).size, 1);
    assert.equal(l[0].larga, hash ? 114 : 96);
    await contesto.close();
  }
});

const STESE = `<div class="card">
  <div class="drow" id="uno" data-menu="m1"><span class="trow-tx"><a class="trow-t riga-link" href="#uno-aperta">Kodak Portra 400</a><span class="trow-s">C‑41 · <a class="link" id="scheda" href="#scheda-aperta">scheda</a></span></span><span class="pill" id="pill">Gruppo</span>${punti("m1")}</div>
  <div class="srow" id="due" data-menu="m2"><span class="srow-d">22 dic</span><span class="srow-tx"><a class="srow-t riga-link" href="#due-aperta">Ilford HP5</a></span>${punti("m2")}</div>
  <div class="drow" id="tre"><a class="drow-t riga-link" href="#tre-aperta">Sala grande</a><div class="drow-b"><button type="button" class="btn" id="conferma">Conferma</button></div></div>
  </div>
  <div class="card"><a class="trow" id="trow" href="#t">Riferimento</a></div>${menuDi("m1")}${menuDi("m2")}<div style="height:200px"></div>`;
const hash = (page) => page.evaluate(() => location.hash);
// un punto della riga lontano da testi e comandi: il rientro in alto a sinistra
const vuoto = (r) => [r.x + 6, r.y + r.h / 2];

test("riga-link: tutta la riga apre; ⋯, pulsanti e altri collegamenti restano sopra", async () => {
  for (const larghezza of [390, 1440]) {
    const { page, contesto, errori } = await banco(STESE, larghezza);
    const tocca = async (x, y) => { await page.evaluate(() => { history.replaceState(null, "", "#"); document.activeElement.blur(); window.premuti = []; }); await page.mouse.click(x, y); await page.waitForTimeout(100); };
    const centro = async (sel) => { const r = await rett(page, sel); return [r.x + r.w / 2, r.y + r.h / 2]; };
    await page.evaluate(() => { document.getElementById("conferma").addEventListener("click", () => window.premuti.push("conferma")); });
    for (const id of ["uno", "due", "tre"]) {
      await tocca(...vuoto(await rett(page, `#${id}`)));
      assert.equal(await hash(page), `#${id}-aperta`, `${larghezza} ${id}`);
    }
    await tocca(...await centro("#pill"));
    assert.equal(await hash(page), "#uno-aperta", "l'etichetta non è un comando");
    await tocca(...await centro("#scheda"));
    assert.equal(await hash(page), "#scheda-aperta");
    await tocca(...await centro("#conferma"));
    assert.deepEqual([await page.evaluate(() => window.premuti), await hash(page)], [["conferma"], ""]);
    for (const [id, m] of [["uno", "m1"], ["due", "m2"]]) {
      await tocca(...await centro(`#${id} .riga-menu`));
      assert.equal(await page.locator(`#${m}`).evaluate((e) => e.matches(":popover-open") || e.open), true, `${larghezza} ${m}: il menu non si apre`);
      assert.equal(await hash(page), "");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("riga-link: l'anello del fuoco sta sulla riga, dentro la scheda e coi suoi angoli; anche in colori forzati", async () => {
  for (const forcedColors of ["none", "active"]) {
    const { page, contesto } = await banco(STESE, 390, "", { forcedColors });
    await page.locator("#uno .riga-link").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const s = (sel) => page.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return [s.outlineStyle, s.outlineWidth, s.outlineOffset, s.borderTopLeftRadius]; });
    assert.deepEqual(await s("#uno"), ["solid", "3px", "-4px", "20px"], forcedColors);
    assert.equal((await s("#uno .riga-link"))[0], "none", "due anelli");
    assert.equal((await s("#due"))[0], "none");
    await page.keyboard.press("Tab"); // il collegamento dentro la riga ha il suo anello, la riga no
    assert.deepEqual([(await s("#scheda"))[0], (await s("#uno"))[0]], ["solid", "none"]);
    await contesto.close();
  }
});

test("riga-link: passaggio e pressione colorano la riga come a.trow, non quando si preme il ⋯", async () => {
  const { page, contesto } = await banco(STESE, 1440);
  const colori = async (sel) => {
    const [x, y] = vuoto(await rett(page, sel));
    await page.mouse.move(x, y);
    await page.waitForTimeout(250);
    const sopra = await fondo(page.locator(sel));
    await page.mouse.down();
    const premuta = await fondo(page.locator(sel));
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await page.waitForTimeout(250);
    return [sopra, premuta];
  };
  const riferimento = await colori("#trow");
  assert.notEqual(riferimento[0], RIPOSO);
  for (const id of ["#uno", "#due"]) assert.deepEqual(await colori(id), riferimento, id);
  const m = await rett(page, "#uno .riga-menu");
  await page.mouse.move(m.x + m.w / 2, m.y + m.h / 2);
  await page.mouse.down();
  await page.waitForTimeout(250);
  assert.equal(await fondo(page.locator("#uno")), RIPOSO, "premendo il ⋯");
  await page.mouse.up();
  await contesto.close();
});

test("riga-link con data-menu: tasto destro e pressione lunga aprono il menu senza aprire la riga", async () => {
  const { page, contesto } = await banco(STESE, 1440);
  await page.mouse.click(...vuoto(await rett(page, "#uno")), { button: "right" });
  await page.waitForTimeout(150);
  assert.equal(await page.locator("#m1").evaluate((e) => e.matches(":popover-open")), true);
  assert.equal(await hash(page), "");
  await contesto.close();

  const d = await banco(STESE, 390);
  const [x, y] = vuoto(await rett(d.page, "#due"));
  const cdp = await d.contesto.newCDPSession(d.page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await d.page.waitForTimeout(700);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await d.page.waitForTimeout(400);
  assert.equal(await d.page.locator("#m2").evaluate((e) => e.open), true, "la pressione lunga non apre");
  assert.equal(await hash(d.page), "", "la riga si è aperta");
  await d.contesto.close();
});

test("in una scheda chi ha un angolo suo lo tiene, anche da ultimo figlio; le righe prendono quello della scheda", async () => {
  const carta = (ultimo) => `<div class="card"><div class="trow">Uno</div>${ultimo}</div>`;
  const { page, contesto } = await banco(`<style>.mia{border-radius:4px}</style><div class="modulo">${carta(punti("m"))}${carta('<button type="button" class="btn">Salva</button>')}${carta('<div class="mia">Mia</div>')}</div>`);
  const angoli = (sel) => page.locator(sel).evaluateAll((l) => l.map((e) => { const s = getComputedStyle(e); return `${s.borderTopLeftRadius} ${s.borderBottomLeftRadius}`; }));
  assert.deepEqual(await angoli(".riga-menu"), ["50% 50%"]);
  assert.deepEqual(await angoli(".card>.btn"), ["22px 22px"]);
  assert.deepEqual(await angoli(".mia"), ["4px 4px"]);
  assert.deepEqual(await angoli(".card>.trow"), ["20px 0px", "20px 0px", "20px 0px"]);
  await contesto.close();
});

test("card pieno: spazio interno attorno a titolo e campi, senza fondo in più e senza angoli sui figli", async () => {
  for (const larghezza of [360, 1440]) {
    const { page, contesto } = await pagina(larghezza);
    const r = await page.locator(".card.pieno").evaluate((c) => {
      const q = c.getBoundingClientRect(), t = c.firstElementChild.getBoundingClientRect(), u = c.lastElementChild.getBoundingClientRect();
      return { spazi: [t.left - q.left, t.top - q.top, q.bottom - u.bottom], dopo: c.querySelector(".fld").getBoundingClientRect().top - t.bottom, angolo: getComputedStyle(c.firstElementChild).borderTopLeftRadius };
    });
    assert.deepEqual(r, { spazi: [20, 20, 20], dopo: 16, angolo: "0px" });
    await contesto.close();
  }
});

test("card pieno: un errore vuoto o un campo nascosto in fondo non aggiungono spazio", async () => {
  const { page, contesto } = await pagina(1440);
  for (const coda of ['<span class="err"></span>', '<input type="hidden">']) {
    const sotto = await page.locator(".card.pieno").first().evaluate((c, coda) => {
      c.innerHTML = `<form><div class="fld"><input class="inp"></div>${coda}</form>`;
      return c.getBoundingClientRect().bottom - c.querySelector(".fld").getBoundingClientRect().bottom;
    }, coda);
    assert.equal(sotto, 20);
  }
  await contesto.close();
});
