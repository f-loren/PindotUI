// Segmenti, barre, valori: le lunghezze seguono i numeri, i nomi e le cifre lunghe non si rompono, le forme restano senza colore.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/numeri.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const tondo = '<span class="trow-ic" aria-hidden="true"><svg class="ic ic-media"><use href="../../pindot/icone.svg#home"/></svg></span>';
const voce = (id, nome, numero, { v = "50%", t = "" } = {}) => `<li id="${id}" style="--v:${v}">${t}<span class="nome">${nome}</span><span class="barre-n">${numero}</span></li>`;

async function banco(html, opzioni, ancora = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + ancora), opzioni);
  await r.page.evaluate((h) => { document.querySelector("main").innerHTML = `<div class="card pieno">${h}</div>`; }, html);
  return r;
}

test("i segmenti stanno fra loro come i numeri, e uno piccolissimo si vede", async () => {
  const seg = (n) => `<span class="chiave tinta-verde" style="flex-grow:${n}"></span>`;
  const { page, contesto } = await banco(`<div class="segmenti" id="a">${seg(26)}${seg(3)}${seg(5)}</div><div class="segmenti" id="b">${seg(1284)}${seg(1)}</div>`, misure(390));
  const larghi = (s) => page.locator(`${s}>span`).evaluateAll((l) => l.map((e) => e.getBoundingClientRect().width));
  const a = await larghi("#a");
  const uno = a[0] / 26;
  assert.ok(Math.abs(a[1] - uno * 3) <= 1 && Math.abs(a[2] - uno * 5) <= 1, `${a}`);
  assert.ok((await larghi("#b"))[1] >= 3.9, "la parte minuscola");
  await contesto.close();
});

test("a 320 px, col tondo: il nome non si spezza, la cifra lunga scende sotto intera, quella corta resta accanto", async () => {
  const html = `<ul class="barre">${voce("lunga", "Assicurazione dei volontari", "1.284.567.890,45&nbsp;€", { t: tondo })}${voce("corta", "Assicurazione dei volontari per le attività", "12&nbsp;€", { t: tondo, v: "25%" })}${voce("nuda", "Neve", "1 <small>4%</small>", { v: "0%" })}</ul>`;
  for (const ancora of ["", "#grande"]) {
    const { page, contesto } = await banco(html, misure(320), ancora);
    const q = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("li")].map((li) => {
      const nome = li.querySelector(".nome"), n = li.querySelector(".barre-n"), t = li.querySelector(".trow-ic");
      const testo = nome.firstChild;
      const spezzate = [...testo.textContent.matchAll(/\S+/g)].filter((m) => { const r = document.createRange(); r.setStart(testo, m.index); r.setEnd(testo, m.index + m[0].length); return r.getClientRects().length > 1; }).length;
      const [a, b, c] = [nome, n, li].map((e) => e.getBoundingClientRect());
      return [li.id, { spezzate, sotto: b.top >= a.bottom - 1, dentro: b.right <= c.right + .5 && b.left >= c.left - .5, righe: n.getClientRects().length, riempita: getComputedStyle(li, "::after").backgroundSize.split(" ")[0], tondo: t ? t.getBoundingClientRect().right <= a.left : null }];
    })));
    assert.deepEqual([q.lunga.spezzate, q.lunga.sotto, q.lunga.dentro, q.lunga.tondo], [0, true, true, true], `${ancora} ${JSON.stringify(q.lunga)}`);
    assert.deepEqual([q.corta.spezzate, q.corta.sotto, q.corta.tondo], [0, false, true], `${ancora} ${JSON.stringify(q.corta)}`);
    assert.deepEqual([q.lunga.riempita, q.corta.riempita, q.nuda.riempita], ["50%", "25%", "0%"]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, ancora);
    await contesto.close();
  }
});

test("i valori stanno affiancati; con «testo grande» al telefono vanno in colonna e le cifre non si spezzano", async () => {
  const html = `<dl class="valori"><div><dt>Incassi</dt><dd>1.040&nbsp;€</dd></div><div><dt>Uscite</dt><dd>910,50&nbsp;€</dd></div></dl>`;
  for (const [w, ancora, affiancati] of [[390, "", true], [390, "#grande", false], [1440, "", true]]) {
    const { page, contesto } = await banco(html, misure(w), ancora);
    const q = await page.locator(".valori>div").evaluateAll((l) => l.map((d) => d.getBoundingClientRect().top));
    assert.equal(q[0] === q[1], affiancati, `${w}${ancora}: ${q}`);
    const alte = await page.locator("dd").evaluateAll((l) => l.map((d) => Math.round(d.getBoundingClientRect().height / parseFloat(getComputedStyle(d).lineHeight))));
    assert.deepEqual(alte, [1, 1], `${w}${ancora}`);
    await contesto.close();
  }
});

test("la legenda con importi oltre il milione: il nome non si spezza, i numeri scendono sotto e stanno nella scheda", async () => {
  const html = `<ul class="legenda"><li><span class="chiave tinta-verde" aria-hidden="true"></span><span class="nome">Versate</span><strong>1.284.567,89&nbsp;€</strong><small>12.284.567,89&nbsp;€</small></li></ul>`;
  for (const [w, ancora] of [[320, ""], [320, "#grande"], [390, ""]]) {
    const { page, contesto } = await banco(html, misure(w), ancora);
    const q = await page.evaluate(() => {
      const [c, nome, a, b] = [".card", ".nome", "strong", "small"].map((s) => document.querySelector(s));
      return { righe: nome.getClientRects().length && Math.round(nome.offsetHeight / parseFloat(getComputedStyle(nome).lineHeight)), fuori: [a, b].filter((n) => n.getBoundingClientRect().right > c.getBoundingClientRect().right).length };
    });
    assert.deepEqual(q, { righe: 1, fuori: 0 }, `${w}${ancora}`);
    await contesto.close();
  }
});

test("importi enormi a 320 px: restano nella scheda, vanno a capo alle migliaia, e prima scende la percentuale", async () => {
  const w = (s) => s.replace(/\./g, ".<wbr>");
  const html = `<ul class="barre">${voce("a", "Sede", w("1.284.567.890.123,45&nbsp;€"), { t: tondo })}${voce("b", "Sede", "1.284.567.890.123,45&nbsp;€", { t: tondo })}${voce("c", "Sede", w("12.284.567,89&nbsp;€") + " <small>46%</small>", { t: tondo })}</ul><ul class="legenda"><li><span class="chiave" aria-hidden="true"></span><span>Versate</span><strong>1.284.567.890.123,45&nbsp;€</strong><small>${w("12.284.567.890.123,45&nbsp;€")}</small></li></ul>`;
  for (const ancora of ["", "#grande"]) {
    const { page, contesto } = await banco(html, misure(320), ancora);
    const q = await page.evaluate(() => {
      const scheda = document.querySelector(".card"), s = getComputedStyle(scheda), b = scheda.getBoundingClientRect();
      const fuori = [...document.querySelectorAll(".barre-n,.legenda :is(strong,small)")].filter((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        return [...r.getClientRects()].some((q) => q.left < b.left + parseFloat(s.paddingLeft) - .5 || q.right > b.right - parseFloat(s.paddingRight) + .5);
      }).map((e) => e.textContent);
      // la cifra di «c» senza la percentuale sta su una riga sola
      const n = document.querySelector("#c .barre-n"), r = document.createRange();
      r.setStart(n, 0);
      r.setEndBefore(n.querySelector("small").previousSibling);
      return { fuori, righeCifra: new Set([...r.getClientRects()].filter((q) => q.width).map((q) => Math.round(q.top))).size };
    });
    assert.deepEqual(q, { fuori: [], righeCifra: 1 }, ancora);
    await contesto.close();
  }
});

test("la fine di una barra è tonda: nell'angolo c'è il binario, a metà altezza il riempimento", async () => {
  const { page, contesto } = await banco(`<ul class="barre">${voce("a", "Neve", "1")}</ul>`, misure(390));
  const foto = (await page.locator("li").screenshot()).toString("base64");
  const [angolo, centro, binario] = await page.evaluate(async (dati) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${dati}`)).blob());
    const g = new OffscreenCanvas(img.width, img.height).getContext("2d");
    g.drawImage(img, 0, 0);
    const meta = Math.floor(img.width / 2);
    return [[meta - 1, img.height - 8], [meta - 2, img.height - 4], [img.width - 20, img.height - 4]].map(([x, y]) => g.getImageData(x, y, 1, 1).data.join());
  }, foto);
  assert.equal(angolo, binario);
  assert.notEqual(centro, binario);
  await contesto.close();
});

test("le tre forme restano diverse, anche con i colori forzati", async () => {
  for (const forcedColors of ["none", "active"]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { forcedColors }));
    const forme = await page.locator(".segmenti").first().locator("span").evaluateAll((l) => l.map((e) => { const s = getComputedStyle(e); return `${s.backgroundImage === "none" ? s.backgroundColor : s.backgroundImage} ${s.boxShadow} ${s.outlineStyle}`; }));
    assert.equal(new Set(forme).size, 3, `${forcedColors}: ${forme}`);
    await contesto.close();
  }
});
