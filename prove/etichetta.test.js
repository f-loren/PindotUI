// Etichetta, tondo, cifra: misure e colori veri nel browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/etichetta.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

// mette l'HTML di prova in una scheda bianca larga quanto si chiede, in cima alla pagina
const metti = (page, html, largo = 300) => page.evaluate(([h, w]) => {
  document.getElementById("prova")?.remove();
  const d = document.createElement("div");
  d.id = "prova";
  d.style.cssText = `width:${w}px;background:var(--superficie);display:flex;flex-wrap:wrap;align-items:flex-start`;
  d.innerHTML = h;
  document.querySelector("main").prepend(d);
}, [html, largo]);
const stile = (page, sel) => page.locator(sel).first().evaluate((el) => {
  const s = getComputedStyle(el), r = el.getBoundingClientRect();
  return { w: r.width, h: r.height, fondo: s.backgroundColor, colore: s.color, bordo: s.borderTopColor, spesso: s.borderTopWidth,
    angolo: parseFloat(s.borderTopLeftRadius), peso: s.fontWeight, corpo: s.fontSize, fuori: el.scrollWidth - el.clientWidth };
});
const colore = (page, valore) => page.evaluate((v) => {
  const e = document.body.appendChild(document.createElement("i"));
  e.style.color = v;
  const c = getComputedStyle(e).color;
  e.remove();
  return c;
}, valore);
const apre = (larghezza, hash = "") => apri(amb.browser, amb.url(PAGINA + hash), misure(larghezza));

test("etichetta: alta 28, peso 400; neutra con velo e filetto, tinta in vetro senza filetto", async () => {
  const { page, contesto } = await apre(1440);
  await metti(page, `<span class="pill">Aperto</span><span class="pill tinta-verde">Pagata</span>`);
  const neutra = await stile(page, "#prova .pill");
  const tinta = await stile(page, "#prova .pill.tinta-verde");
  assert.deepEqual([neutra.h, neutra.peso, neutra.corpo, neutra.spesso], [28, "400", "16px", "1px"]);
  assert.equal(neutra.fondo, await colore(page, "var(--velo)"));
  assert.equal(neutra.bordo, await colore(page, "var(--linea)"));
  assert.equal(tinta.fondo, await colore(page, "var(--tinta-verde-vetro)"));
  assert.equal(tinta.colore, await colore(page, "var(--tinta-verde-scritta)"));
  assert.match(tinta.bordo, /, 0\)$/);
  await contesto.close();
});

for (const hash of ["", "#grande"]) {
  test(`etichetta lunga${hash}: va a capo, non esce, l'angolo resta di mezza altezza`, async () => {
    const { page, contesto } = await apre(390, hash);
    await metti(page, `<span class="pill">Rinnovo dell'iscrizione annuale al coordinamento delle associazioni</span><span class="pill">Precipitevolissimevolmenteprecipitevolissimevolmente</span>`, 200);
    for (const el of await page.locator("#prova .pill").all()) {
      const r = await el.evaluate((e) => ({ w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, fuori: e.scrollWidth - e.clientWidth, a: parseFloat(getComputedStyle(e).borderTopLeftRadius) }));
      assert.ok(r.w <= 200 && r.fuori <= 0, JSON.stringify(r));
      assert.ok(r.h > 40, "non è andata a capo");
      assert.equal(r.a, 14);
    }
    await contesto.close();
  });
}

test("tondo delle iniziali: cerchio da 32, con «testo grande» 36, e le lettere ci stanno", async () => {
  for (const [hash, lato] of [["", 32], ["#grande", 36]]) {
    const { page, contesto } = await apre(390, hash);
    await metti(page, `<span class="av">MR</span><span class="av">G</span><span class="av tinta-viola">MW</span><span class="av">WW</span><span class="av" role="img" aria-label="Senza nome"><svg class="ic ic-piccola" aria-hidden="true"><use href="../../pindot/icone.svg#user-round"/></svg></span>`);
    for (const el of await page.locator("#prova .av").all()) {
      const r = await el.evaluate((e) => {
        const g = document.createRange();
        g.selectNodeContents(e);
        return { w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, dentro: g.getBoundingClientRect().width, a: getComputedStyle(e).borderTopLeftRadius };
      });
      assert.deepEqual([r.w, r.h, r.a], [lato, lato, "50%"]);
      assert.ok(r.dentro <= lato, `iniziali larghe ${r.dentro}`);
    }
    assert.equal((await stile(page, "#prova .av.tinta-viola")).fondo, await colore(page, "var(--tinta-viola-vetro)"));
    await contesto.close();
  }
});

test("tondo di riga: alto quanto il pulsante; colore da una tinta, da --c, o neutro", async () => {
  for (const [larghezza, lato] of [[1440, 36], [390, 44]]) {
    const { page, contesto } = await apre(larghezza);
    await metti(page, `<span class="trow-ic"></span><span class="trow-ic tinta-azzurro"></span><span class="trow-ic" style="--c:var(--errore)"></span>`);
    const [neutro, tinta, mio] = await page.locator("#prova .trow-ic").evaluateAll((l) => l.map((e) => {
      const s = getComputedStyle(e);
      return { w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, fondo: s.backgroundColor, colore: s.color };
    }));
    assert.deepEqual([neutro.w, neutro.h], [lato, lato]);
    assert.equal(neutro.colore, await colore(page, "var(--inchiostro)"));
    assert.equal(neutro.fondo, await colore(page, "color-mix(in srgb,var(--grigio) 12%,var(--superficie))"));
    assert.equal(tinta.fondo, await colore(page, "var(--tinta-azzurro-vetro)"));
    assert.equal(tinta.colore, await colore(page, "var(--tinta-azzurro-scritta)"));
    assert.equal(mio.fondo, await colore(page, "color-mix(in srgb,var(--errore) 12%,var(--superficie))"));
    assert.equal(mio.colore, await colore(page, "var(--errore)"));
    await contesto.close();
  }
});

// le righe vere di un testo, lettera per lettera
const righe = (el) => {
  const linee = [];
  let y = null;
  const giro = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  while (giro.nextNode()) {
    const n = giro.currentNode;
    for (let i = 0; i < n.length; i++) {
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const q = r.getClientRects()[0];
      if (!q) continue;
      if (y === null || q.top > y + q.height / 2) linee.push("");
      y = q.top;
      linee[linee.length - 1] += n.textContent[i];
    }
  }
  return linee;
};

for (const hash of ["", "#grande"]) {
  test(`cifra enorme${hash}: con <wbr> va a capo solo fra le migliaia e non esce`, async () => {
    const { page, contesto } = await apre(360, hash);
    for (const largo of [200, 260, 320]) {
      await metti(page, `<div style="display:flex;width:100%"><p class="cifra">−1.<wbr>284.<wbr>567.<wbr>890,45&nbsp;€</p></div>`, largo);
      const linee = await page.locator("#prova .cifra").evaluate(righe);
      assert.ok(linee.length > 1, "non va a capo");
      for (const l of linee.slice(0, -1)) assert.ok(l.endsWith("."), `spezzata a metà: ${linee.join(" | ")}`);
      assert.ok(await page.locator("#prova .cifra").evaluate((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= e.closest("#prova").getBoundingClientRect().right), "esce dal contenitore");
    }
    // senza <wbr> si spezza, ma resta dentro
    await metti(page, `<div style="display:flex;width:100%"><p class="cifra">1.284.567.890,45&nbsp;€</p></div>`, 200);
    assert.ok(await page.locator("#prova .cifra").evaluate((e) => e.getBoundingClientRect().width <= 200 && e.scrollWidth <= e.clientWidth));
    await contesto.close();
  });
}

test("cifra: corpo, interlinea e cifre tabellari del ruolo", async () => {
  const { page, contesto } = await apre(1440);
  await metti(page, `<span class="cifra">24</span>`);
  assert.deepEqual(await page.locator("#prova .cifra").evaluate((e) => {
    const s = getComputedStyle(e);
    return [s.fontSize, s.lineHeight, s.fontWeight, s.fontVariantNumeric];
  }), ["36px", "40px", "500", "tabular-nums"]);
  await contesto.close();
});

test("esempio «Cifra»: i due totali sono staccati fra loro più di ogni parola dal suo numero", async () => {
  for (const [larghezza, hash] of [[360, "#grande"], [390, ""], [1440, ""]]) {
    const { page, contesto } = await apre(larghezza, hash);
    const [primo, secondo] = await page.locator(".cam-totali > div").evaluateAll((l) => l.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left, y: r.top, r: r.right, b: r.bottom };
    }));
    assert.ok(Math.max(secondo.x - primo.r, secondo.y - primo.b) >= 24, `${larghezza}: ${JSON.stringify([primo, secondo])}`);
    await contesto.close();
  }
});
