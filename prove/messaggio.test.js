// Messaggio fisso: fondo pieno o vetro, contrasti sui puntini, comandi accanto o sotto, ruoli, dati peggiori.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, esamina } = require("./aiuto");

const PAGINA = "campionario/pezzi/messaggio.html";
const TINTE = ["rosa", "arancio", "giallo", "verde", "acqua", "azzurro", "viola"];
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const ic = `<svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#bell"/></svg>`;
const msg = (id, { tinta, testo = "La quota scade il 31 gennaio.", titolo = "", az = [], icona = true } = {}) =>
  `<div class="messaggio${tinta ? ` tinta-${tinta}` : ""}" id="${id}">${icona ? ic : ""}<div class="messaggio-t">${titolo && `<strong>${titolo}</strong>`}<p>${testo}</p></div>${
    az.length ? `<div class="messaggio-az">${az.map(([t, c = "btn"]) => `<button type="button" class="${c}">${t}</button>`).join("")}</div>` : ""}</div>`;

async function banco(opzioni = misure(1440), html = "", hash = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + hash), opzioni);
  await r.page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, html);
  return r;
}
const stile = (page, sel, nomi) => page.locator(sel).evaluate((e, nomi) => { const s = getComputedStyle(e); return nomi.map((n) => s[n]); }, nomi);
const scatola = (page, sel) => page.locator(sel).boundingBox();
const bianco = "rgb(255, 255, 255)", tasto = "rgb(236, 233, 225)", errore = "rgb(179, 38, 30)";

test("neutro a fondo pieno con l'ombra; con la tinta in vetro e scritta della tinta; nessun bordo né barra di lato", async () => {
  const { page, contesto } = await banco(misure(1440), msg("n") + msg("a", { tinta: "azzurro" }));
  assert.deepEqual(await stile(page, "#n", ["backgroundColor", "color", "borderTopLeftRadius"]), [bianco, "rgb(28, 27, 25)", "20px"]);
  assert.notEqual((await stile(page, "#n", ["boxShadow"]))[0], "none");
  assert.deepEqual(await stile(page, "#a", ["backgroundColor", "color", "boxShadow"]), ["rgba(112, 198, 255, 0.38)", "rgb(32, 75, 109)", "none"]);
  for (const id of ["#n", "#a"]) assert.deepEqual(await stile(page, id, ["borderLeftStyle", "borderLeftWidth"]), ["none", "0px"]);
  assert.ok((await scatola(page, "#a")).y - ((await scatola(page, "#n")).y + (await scatola(page, "#n")).height) === 12, "due messaggi si staccano");
  await contesto.close();
});

test("le sette tinte: scritta almeno 6,5:1 sul vetro steso sulla tela, almeno 4,5:1 anche sopra un puntino", async () => {
  const { page, contesto } = await banco(misure(390), TINTE.map((t) => msg(t, { tinta: t, titolo: "Titolo" })).join(""));
  const rapporti = await page.evaluate((tinte) => tinte.map((t) => {
    const num = (s) => s.match(/[\d.]+/g).map(Number), s = getComputedStyle(document.getElementById(t)), [r, g, b, a] = num(s.backgroundColor);
    const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((tot, k, i) => { const v = c[i] / 255; return tot + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
    const sopra = (nome) => {
      const sotto = getComputedStyle(document.documentElement).getPropertyValue(nome).trim().slice(1).match(/../g).map((x) => parseInt(x, 16));
      return (luce([r, g, b].map((v, i) => v * a + sotto[i] * (1 - a))) + 0.05) / (luce(num(s.color)) + 0.05);
    };
    return [t, a, sopra("--colore-tela"), sopra("--colore-puntini")];
  }), TINTE);
  assert.deepEqual(rapporti.filter(([, velatura, tela, punto]) => !(velatura === 0.38 && tela >= 6.5 && punto >= 4.5)), []);
  await contesto.close();
});

test("comandi: sul neutro il tasto; sul vetro bianco con l'ombra, col mouse sopra cambia, il pericolo premuto resta rosso", async () => {
  const az = [["Rinnova"], ["Elimina", "btn pericolo"], ["Principale", "btn pri"]];
  const { page, contesto } = await banco(misure(1440), msg("n", { az }) + msg("a", { tinta: "giallo", az }));
  const fondo = async (sel) => (await stile(page, sel, ["backgroundColor"]))[0];
  assert.equal(await fondo("#n .btn >> nth=0"), tasto);
  assert.equal(await fondo("#a .btn >> nth=0"), bianco);
  assert.notEqual((await stile(page, "#a .btn >> nth=0", ["boxShadow"]))[0], "none");
  assert.equal(await fondo("#a .pri"), "rgb(255, 214, 10)");
  await page.locator("#a .btn >> nth=0").hover();
  await page.waitForTimeout(300);
  assert.notEqual(await fondo("#a .btn >> nth=0"), bianco);
  await page.locator("#a .pericolo").hover();
  await page.mouse.down();
  await page.waitForTimeout(300);
  assert.equal(await fondo("#a .pericolo"), errore);
  await page.mouse.up();
  await contesto.close();
});

// l'icona è al centro della prima riga, e il testo comincia dopo di lei
async function allineato(page, id) {
  const [i, t] = [await scatola(page, `#${id} > .ic`), await page.locator(`#${id} .messaggio-t > :first-child`).boundingBox()];
  assert.ok(Math.abs(i.y + i.height / 2 - (t.y + 14)) <= 1.5, `${id}: icona ${i.y} testo ${t.y}`);
  assert.equal(t.x - (i.x + i.width), 12, id);
}

test("al computer i comandi stanno accanto al testo, a destra; il testo è al centro del primo comando", async () => {
  const { page, contesto } = await banco(misure(1440), `<div class="modulo">${msg("a", { tinta: "verde", az: [["Rinnova"]] })}${msg("b")}</div>`);
  const [t, c, m] = [await page.locator("#a p").boundingBox(), await scatola(page, "#a .btn"), await scatola(page, "#a")];
  assert.ok(c.x > t.x + t.width, "accanto");
  assert.ok(Math.abs(c.y + c.height / 2 - (t.y + 14)) <= 1, `${c.y} ${t.y}`);
  assert.ok(Math.abs(m.x + m.width - 20 - (c.x + c.width)) <= 1, "a destra");
  await allineato(page, "a");
  await allineato(page, "b");
  await contesto.close();
});

test("sul telefono i comandi stanno sotto, allineati al testo; in un posto stretto vanno sotto anche al computer", async () => {
  for (const [larghezza, html] of [[390, msg("a", { az: [["Sì"]] })], [1440, `<div class="cam-stretto">${msg("a", { az: [["Completa i dati"], ["Più tardi"]] })}</div>`]]) {
    const { page, contesto } = await banco(misure(larghezza), html);
    const [t, c] = [await page.locator("#a p").boundingBox(), await scatola(page, "#a .btn >> nth=0")];
    assert.ok(c.y >= t.y + t.height, `${larghezza}: sotto`);
    assert.ok(Math.abs(c.x - t.x) <= 1, `${larghezza}: allineati ${c.x} ${t.x}`);
    await allineato(page, "a");
    await contesto.close();
  }
});

test("senza icona il testo parte dal bordo; senza titolo e senza comandi sta in piedi", async () => {
  const { page, contesto } = await banco(misure(1440), msg("a", { icona: false }));
  const [m, t] = [await scatola(page, "#a"), await page.locator("#a p").boundingBox()];
  assert.equal(t.x - m.x, 20);
  assert.equal(m.height, 60);
  await contesto.close();
});

test("nella pagina: chi c'è all'apertura non ha ruoli; chi compare dopo entra in un role=status già presente", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390));
  assert.equal(await page.locator(".messaggio[role], [role] .messaggio").count(), 0);
  assert.equal(await page.getByRole("status").count(), 1);
  assert.equal((await page.getByRole("status").innerText()).trim(), "");
  await page.getByRole("button", { name: "Salva le modifiche" }).tap();
  assert.match(await page.getByRole("status").innerText(), /Le modifiche sono state salvate/);
  await page.getByRole("button", { name: "Salva le modifiche" }).tap();
  assert.equal(await page.getByRole("status").locator(".messaggio").count(), 1, "non si accumulano");
  await contesto.close();
});

test("dati peggiori: parole lunghissime, numeri enormi, testo grande, a 360, 390, 900 e zoom: nulla esce", async () => {
  const lunga = "Precipitevolissimevolmenteprecipitevolissimevolmente";
  const html = msg("a", { tinta: "giallo", titolo: lunga, testo: "nome.cognome.lunghissimo@associazionedivolontariato.example 1.284.567.890.123,45&nbsp;€", az: [[lunga, "btn pri"], ["Rinnova l’iscrizione annuale al coordinamento interprovinciale"]] })
    + msg("b", { testo: "", titolo: "" }) + msg("c", { testo: lunga, icona: false, az: [["A"]] });
  for (const larghezza of [360, 390, 720, 900]) {
    for (const hash of ["", "#grande"]) {
      const { page, contesto } = await banco(misure(larghezza), html, hash);
      const dito = larghezza < 760;
      const r = await page.evaluate(esamina, dito);
      assert.deepEqual([r.largo, r.contrasti, r.piccoli], [larghezza, [], []], `${larghezza}${hash}`);
      const fuori = await page.evaluate(() => [...document.querySelectorAll(".messaggio")].filter((e) => e.scrollWidth > e.clientWidth || [...e.querySelectorAll("*")].some((f) => !f.closest("svg") && f.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5)).map((e) => e.id));
      assert.deepEqual(fuori, [], `${larghezza}${hash}`);
      await contesto.close();
    }
  }
});

test("«trasparenza ridotta» il pastello; colori forzati un contorno", async () => {
  let { page, contesto } = await banco(misure(1440), msg("a", { tinta: "azzurro" }) + msg("n"));
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  assert.equal((await stile(page, "#a", ["backgroundColor"]))[0], "rgb(208, 236, 255)");
  await contesto.close();
  ({ page, contesto } = await banco(misure(1440, { forcedColors: "active" }), msg("a", { tinta: "azzurro" }) + msg("n")));
  for (const id of ["#a", "#n"]) assert.deepEqual(await stile(page, id, ["borderTopWidth", "borderTopStyle"]), ["1px", "solid"]);
  await contesto.close();
});

test("i comandi accanto al testo stanno al centro in verticale; una riga resta allineata; sotto non cambia", async () => {
  const az = [["Trova"]];
  const misura = (page, id) => page.locator(`#${id}`).evaluate((m) => {
    const r = (e) => e.getBoundingClientRect(), b = r(m.querySelector(".btn")), t = r(m.querySelector(".messaggio-t")), q = r(m);
    return { centro: Math.abs(b.top + b.height / 2 - q.top - q.height / 2), sopra: b.top - t.top, sotto: b.top - t.bottom, alto: q.height };
  });
  const { page, contesto } = await banco(misure(1000), msg("una", { az }) + msg("due", { az, titolo: "Tre foto mancano" }));
  assert.ok((await misura(page, "una")).centro <= 0.5);
  assert.equal((await misura(page, "una")).sopra, 0);
  const due = await misura(page, "due");
  assert.ok(due.centro <= 0.5 && due.sopra > 0, JSON.stringify(due));
  await contesto.close();
  const stretto = await banco(misure(390), msg("due", { az, titolo: "Tre foto mancano" }));
  assert.equal((await misura(stretto.page, "due")).sotto, 12);
  await stretto.contesto.close();
});
