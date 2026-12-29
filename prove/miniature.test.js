// Miniature: gesti della scelta, col mouse, col dito e da tastiera; senza script; sopra la foto; taglio.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, esamina, senzaConteggio } = require("./aiuto");

const PAGINA = "campionario/pezzi/miniature.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const IMG = `<img alt="Foto" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='200'%3E%3Crect width='300' height='200' fill='%239db8d2'/%3E%3C/svg%3E">`;
const voce = (i, altro = "") => `<button type="button" class="miniatura" id="b${i}" aria-pressed="false" ${altro}>${IMG}</button>`;
const spunta = (i, altro = "") => `<label class="miniatura" id="l${i}">${IMG}<input type="checkbox" name="foto" value="${i}" aria-label="Foto ${i}" ${altro}></label>`;
// quattro colonne: b0 b1 b2 b3 / b4 b6 b7 b8 / b9 (b5 è nascosta, b3 spenta)
const BANCO = `<div style="width:460px">
  <div class="miniature" id="g" data-scelta style="--mini-lato:100px">${[0, 1, 2].map((i) => voce(i)).join("")}${voce(3, "disabled")}${voce(4)}${voce(5, "hidden")}${[6, 7, 8, 9].map((i) => voce(i)).join("")}</div>
  <p tabindex="0" id="fuori">Fuori</p>
  <form id="f"><div class="miniature" data-scelta style="--mini-lato:100px">${spunta(0)}${spunta(1)}${spunta(2, "disabled")}${spunta(3)}</div><button class="btn" id="invia">Invia</button><button type="reset" class="btn" id="azzera">Azzera</button></form>
  <dialog id="d" aria-label="Finestra"><div class="miniature" data-scelta style="--mini-lato:100px">${voce(20)}${voce(21)}</div></dialog>
  <button type="button" class="btn" popovertarget="p">Menu</button><div id="p" popover><button type="button" class="btn">Voce</button></div>
  <div class="miniature" id="ferma">${voce(30)}</div>
  <div class="miniature" id="altre" data-scelta><a class="miniatura" id="a0" href="#x">${IMG}</a></div>
</div>`;

async function banco(opzioni = misure(1440), prima) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  if (prima) await prima(r.page);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.gesti = [];
    window.inviati = 0;
    document.addEventListener("scelta", (e) => window.gesti.push(e.detail.scelte.map((x) => x.id).join(" ")));
    document.getElementById("f").addEventListener("submit", (e) => { e.preventDefault(); window.inviati++; });
  }, BANCO);
  return r;
}
const scelte = (page, g = "#g") => page.evaluate((g) => [...document.querySelectorAll(g + " [aria-pressed=true]")].map((e) => e.id).join(" "), g);
const gesti = (page) => page.evaluate(() => window.gesti.splice(0));
const spuntate = (page) => page.evaluate(() => [...document.querySelectorAll("#f input:checked")].map((e) => e.value).join(" "));
const detto = async (page) => { await page.waitForTimeout(250); return page.locator(".sr[aria-live]").textContent(); };
const fuoco = (page) => page.evaluate(() => document.activeElement.closest(".miniatura")?.id);

test("col mouse: il clic sceglie solo quella, Ctrl e ⌘ aggiungono o tolgono, ⇧ prende dall'ultima a questa; un evento a gesto", async () => {
  const { page, contesto, errori } = await banco();
  const b = (i) => page.locator(`#b${i}`);
  await b(0).click();
  await b(2).click();
  assert.equal(await scelte(page), "b2");
  assert.deepEqual(await gesti(page), ["b0", "b2"]);
  await b(2).click();
  assert.deepEqual(await gesti(page), [], "nessun cambio, nessun evento");
  const modCtrl = process.platform === "darwin" ? "Meta" : "Control";
  await b(4).click({ modifiers: [modCtrl] });
  await b(2).click({ modifiers: ["Meta"] });
  assert.equal(await scelte(page), "b4");
  await b(1).click({ modifiers: ["Shift"] });
  assert.equal(await scelte(page), "b1 b2 b4", "dall'ultima senza ⇧ (b2) a questa, e le altre restano");
  await b(7).click({ modifiers: ["Shift"] });
  assert.equal(await scelte(page), "b1 b2 b4 b6 b7", "spente e nascoste no");
  assert.equal((await gesti(page)).length, 4);
  await b(3).click({ force: true });
  assert.deepEqual(await gesti(page), []);
  await b(8).click();
  assert.equal(await scelte(page), "b8");
  assert.equal(await detto(page), "1 scelta");
  if (process.platform === "darwin") {
    await b(4).evaluate((el) => {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }));
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true, detail: 1 }));
    });
    assert.equal(await scelte(page), "b4 b8", "ctrlKey aggiunge");
    await b(4).evaluate((el) => {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }));
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true, detail: 1 }));
    });
    assert.equal(await scelte(page), "b8", "ctrlKey toglie");
  }
  await page.locator("#b30").click();
  assert.equal(await page.locator("#b30").getAttribute("aria-pressed"), "false", "senza data-scelta decide l'app");
  await page.locator("#a0").click();
  assert.match(page.url(), /#x$/, "il collegamento resta un collegamento");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("col dito ogni tocco aggiunge o toglie, anche dove il clic si dichiara «mouse»", async () => {
  for (const prima of [null, senzaConteggio]) {
    const { page, contesto } = await banco(misure(390), prima);
    await page.locator("#b0").tap();
    await page.locator("#b2").tap();
    assert.equal(await scelte(page), "b0 b2");
    await page.locator("#b0").tap();
    assert.equal(await scelte(page), "b2");
    assert.equal((await gesti(page)).length, 3);
    await page.locator("#l0").tap();
    await page.locator("#l1").tap();
    assert.equal(await spuntate(page), "0 1");
    assert.equal((await gesti(page)).length, 2);
    await contesto.close();
  }
});

test("tastiera: Spazio e Invio, frecce secondo la griglia vera, ⌘A e Ctrl+A, Esc solo col fuoco nella griglia", async () => {
  const { page, contesto } = await banco();
  await page.locator("#b0").focus();
  await page.keyboard.press("Space");
  assert.equal(await scelte(page), "b0");
  await page.keyboard.press("ArrowRight");
  assert.equal(await fuoco(page), "b1");
  await page.keyboard.press("Enter");
  assert.equal(await scelte(page), "b0 b1");
  for (const [tasto, qui] of [["ArrowDown", "b6"], ["ArrowDown", "b9"], ["ArrowUp", "b4"], ["ArrowUp", "b0"], ["ArrowLeft", "b0"]]) {
    await page.keyboard.press(tasto);
    assert.equal(await fuoco(page), qui, tasto);
  }
  await page.locator("#b2").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await fuoco(page), "b4", "la spenta si salta");
  await gesti(page);
  await page.keyboard.press("Control+a");
  assert.equal(await scelte(page), "b0 b1 b2 b4 b6 b7 b8 b9");
  assert.equal(await detto(page), "8 scelte");
  await page.keyboard.press("Escape");
  assert.equal(await scelte(page), "");
  assert.equal(await detto(page), "Nessuna scelta");
  await page.keyboard.press("Meta+a");
  assert.equal((await gesti(page)).length, 3);
  await page.locator("#fuori").focus();
  await page.keyboard.press("Escape");
  assert.equal((await scelte(page)).split(" ").length, 8);
  // con un menu aperto Esc chiude lui
  await page.locator("[popovertarget=p]").click();
  await page.locator("#b0").focus();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#p").isVisible(), false);
  assert.equal((await scelte(page)).split(" ").length, 8);
  // dentro una finestra Esc chiude la finestra, e la scelta resta
  await page.locator("#d").evaluate((d) => d.showModal());
  await page.locator("#b20").click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#d").evaluate((d) => d.open), false);
  assert.equal(await scelte(page, "#d"), "b20");
  await contesto.close();
});

test("con la casella: stessi gesti, il modulo la invia, Invio non lo invia, reset torna com'era", async () => {
  const { page, contesto } = await banco();
  await page.locator("#l0").click();
  await page.locator("#l3").click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
  assert.equal(await spuntate(page), "0 3");
  await page.locator("#l1").click();
  assert.equal(await spuntate(page), "1");
  await page.locator("#l3").click({ modifiers: ["Shift"] });
  assert.equal(await spuntate(page), "1 3");
  assert.equal((await gesti(page)).length, 4);
  await page.locator("#l0 input").focus();
  await page.keyboard.press("Space");
  assert.equal(await spuntate(page), "0 1 3");
  await page.keyboard.press("Enter");
  assert.equal(await spuntate(page), "1 3");
  assert.equal((await gesti(page)).length, 2);
  assert.equal(await page.evaluate(() => window.inviati), 0);
  assert.deepEqual(await page.locator("#f").evaluate((f) => new FormData(f).getAll("foto")), ["1", "3"]);
  await page.locator("#azzera").click();
  assert.equal(await spuntate(page), "");
  await contesto.close();
});

test("senza script la casella si spunta e si vede, e il pulsante d'invio invia", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  const l = page.locator("label.miniatura").first();
  const c = l.locator("input");
  const era = await c.isChecked();
  await l.tap();
  assert.equal(await c.isChecked(), !era);
  assert.equal(await l.evaluate((e) => getComputedStyle(e, "::after").content), era ? "none" : '""');
  assert.ok(await page.locator("form button.miniatura[type=submit]").count());
  await contesto.close();
});

test("si vede: anello e spunta sulla scelta, fuoco più in fuori, spenta, foto intera o piena; colori forzati", async () => {
  const { page, contesto } = await banco();
  const stile = (id, che = "outlineStyle") => page.locator(`#${id} img`).evaluate((e, che) => getComputedStyle(e)[che], che);
  await page.locator("#b0").click();
  await page.mouse.move(0, 0);
  assert.equal(await stile("b0"), "solid");
  assert.equal(await stile("b1"), "none");
  assert.match(await page.locator("#b0").evaluate((e) => getComputedStyle(e, "::after").backgroundImage), /svg/);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("#b1").evaluate((e) => getComputedStyle(e).outlineStyle), "solid");
  assert.ok(await page.locator("#b1").evaluate((e) => parseFloat(getComputedStyle(e).outlineOffset) > 4));
  assert.ok(await page.locator("#b3").evaluate((e) => +getComputedStyle(e).opacity < 1));
  assert.equal(await stile("b0", "objectFit"), "contain");
  await page.locator("#g").evaluate((g) => g.classList.add("piena"));
  assert.equal(await stile("b0", "objectFit"), "cover");
  await page.emulateMedia({ forcedColors: "active" });
  assert.equal(await stile("b0", "outlineWidth"), "3px");
  assert.equal(await stile("b1", "borderTopStyle"), "solid");
  await contesto.close();
});

test("sopra la foto, a 85 px e con parole lunghe: spunta, conto ed etichetta non si toccano, niente esce", async () => {
  for (const [w, hash] of [[390, ""], [390, "#grande"], [1440, "#compatta"]]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + hash), misure(w));
    const guasti = await page.evaluate(() => {
      const tocca = (a, b) => a && b && a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
      const out = [];
      let guardate = 0;
      for (const m of document.querySelectorAll(".miniatura:has(>.pill, >.miniatura-n)")) {
        const r = m.getBoundingClientRect();
        const s = getComputedStyle(m, "::after");
        const segno = s.content === "none" ? null : { left: r.left + parseFloat(s.left), top: r.top + parseFloat(s.top), right: r.left + parseFloat(s.left) + parseFloat(s.width), bottom: r.top + parseFloat(s.top) + parseFloat(s.height) };
        const p = m.querySelector(":scope > .pill")?.getBoundingClientRect();
        const n = m.querySelector(":scope > .miniatura-n")?.getBoundingClientRect();
        const f = m.querySelector(":scope > :is(img, .miniatura-vuota)").getBoundingClientRect();
        guardate++;
        const nome = (m.textContent || "").trim();
        if (tocca(p, n) || tocca(p, segno) || tocca(n, segno)) out.push("si toccano " + nome);
        for (const q of [p, n]) if (q && (q.left < f.left - .5 || q.right > f.right + .5 || q.top < f.top - .5 || q.bottom > f.bottom + .5)) out.push("esce " + nome);
      }
      return { out, guardate };
    });
    assert.deepEqual(guasti.out, [], `${w}${hash}`);
    assert.ok(guasti.guardate >= 9);
    await contesto.close();
  }
});

test("duecento foto nate dopo: stessi gesti, un evento solo", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.locator("#mostra-200").click();
  assert.equal(await page.locator("#duecento .miniatura").count(), 200);
  await page.evaluate(() => { window.n = 0; document.addEventListener("scelta", (e) => { window.n++; window.quante = e.detail.scelte.length; }); });
  await page.locator("#duecento .miniatura").first().focus();
  await page.keyboard.press("Control+a");
  assert.deepEqual(await page.evaluate(() => [window.n, window.quante]), [1, 200]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("taglio: accenderlo non sposta le foto, resta con la foto che precede, al dito si prende", async () => {
  for (const w of [360, 390, 900, 1440]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(w));
    const posti = () => page.evaluate(() => [...document.querySelectorAll(".in-fila .miniatura")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width]; }));
    const prima = await posti();
    await page.evaluate(() => document.querySelectorAll(".taglio").forEach((t) => t.setAttribute("aria-pressed", String(t.getAttribute("aria-pressed") !== "true"))));
    assert.deepEqual(await posti(), prima, `${w}`);
    const tagli = await page.evaluate(() => [...document.querySelectorAll(".in-fila .taglio")].map((t) => {
      const r = t.getBoundingClientRect();
      const f = t.previousElementSibling.getBoundingClientRect();
      const d = t.nextElementSibling?.getBoundingClientRect();
      const g = t.parentElement.getBoundingClientRect();
      return { riga: Math.abs(r.top - f.top) < 1, accanto: r.left >= f.left + f.width / 2 && r.left <= f.right + 1,
        copre: Math.max(f.right - r.left, d && Math.abs(d.top - r.top) < 1 ? r.right - d.left : 0), dentro: r.right <= g.right + .5,
        largo: r.width, alto: r.height };
    }));
    assert.ok(tagli.length >= 8);
    for (const t of tagli) {
      assert.ok(t.riga && t.accanto && t.dentro, `${w} ${JSON.stringify(t)}`);
      assert.ok(t.copre <= 10.5, `${w}: copre ${t.copre}`);
      if (w < 760) assert.ok(t.largo >= 43.9 && t.alto >= 43.9, `${w}: ${t.largo}×${t.alto}`);
    }
    const esame = await page.evaluate(esamina, w < 760);
    assert.deepEqual([esame.contrasti, esame.piccoli, esame.largo], [[], [], w]);
    await contesto.close();
  }
});

test("con la casella: dopo il clic del mouse Ctrl+A, Esc e frecce valgono, senza anello del fuoco; aria-disabled non si sceglie", async () => {
  const { page, contesto } = await banco();
  await page.locator("#l0").click();
  assert.equal(await fuoco(page), "l0");
  assert.equal(await page.locator("#l0 input:focus-visible").count(), 0);
  await page.keyboard.press("Control+a");
  assert.equal(await spuntate(page), "0 1 3");
  await page.keyboard.press("Escape");
  assert.equal(await spuntate(page), "");
  await page.locator("#l1").evaluate((l) => { l.setAttribute("aria-disabled", "true"); l.querySelector("input").focus(); });
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  assert.equal(await spuntate(page), "");
  await contesto.close();
});

test("taglio: in contenitore più stretto di --mini-lato + --spazio-6 segue l'altezza della miniatura", async () => {
  const { page, contesto } = await banco();
  const r = await page.evaluate(() => {
    document.body.innerHTML = '<div style="width:140px"><div class="miniature in-fila" style="--mini-lato:160px">' +
      `<button type="button" class="miniatura" aria-pressed="false">${document.querySelector(".miniatura")?.innerHTML || ""}</button>` +
      '<button type="button" class="taglio" aria-pressed="true" aria-label="Taglio"></button></div></div>';
    const img = document.querySelector(".miniatura img");
    const tag = document.querySelector(".taglio");
    return [Math.round(img.getBoundingClientRect().height), Math.round(tag.getBoundingClientRect().height)];
  });
  assert.equal(r[0], r[1]);
  await contesto.close();
});

const monta = (page, html) => page.evaluate((h) => {
  document.querySelector("main").innerHTML = h;
  if (!window.gesti) document.addEventListener("scelta", (e) => window.gesti.push(e.detail.scelte.map((x) => x.id).join(" "))); // banco() ascolta già
  window.gesti = [];
}, html);
const foto = (w, h) => `<img alt="Foto" width="${w}" height="${h}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'%3E%3Crect width='${w}' height='${h}' fill='%231d2433'/%3E%3C/svg%3E">`;
const caricate = (page) => page.evaluate(() => Promise.all([...document.querySelectorAll("main img")].map((i) => i.complete || new Promise((ok) => { i.onload = i.onerror = ok; }))));

test("⇧clic dopo Esc: niente è scelto, è un clic normale e diventa la nuova partenza", async () => {
  const { page, contesto } = await banco();
  await page.locator("#b1").click();
  await page.keyboard.press("Escape");
  await page.locator("#b6").click({ modifiers: ["Shift"] });
  assert.equal(await scelte(page), "b6");
  await page.locator("#b8").click({ modifiers: ["Shift"] });
  assert.equal(await scelte(page), "b6 b7 b8");
  await contesto.close();
});

test("una miniatura che non si apre e non si sceglie: cursore normale, niente anello né scala, frecce e scelta la saltano", async () => {
  const { page, contesto, errori } = await banco();
  await monta(page, `<div class="miniature" data-scelta style="--mini-lato:100px">${voce(40)}${["div", "span", "figure"].map((t, i) => `<${t} class="miniatura" id="d${i}">${IMG}</${t}>`).join("")}${voce(44)}</div>`);
  for (const i of [0, 1, 2]) {
    const d = page.locator(`#d${i}`);
    await d.hover();
    await page.mouse.down();
    await page.waitForTimeout(250);
    assert.deepEqual(await d.evaluate((e) => [getComputedStyle(e).cursor, getComputedStyle(e.firstElementChild).outlineStyle, getComputedStyle(e.firstElementChild).transform]), ["default", "none", "none"], `d${i}`);
    await page.mouse.up();
  }
  assert.deepEqual(await gesti(page), []);
  await page.locator("#b40").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await fuoco(page), "b44");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await fuoco(page), "b40");
  await page.keyboard.press("Control+a");
  assert.deepEqual(await gesti(page), ["b40 b44"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("il passaggio del mouse si vince con una classe sola dell'app", async () => {
  const { page, contesto } = await banco();
  await page.addStyleTag({ content: ".miniatura.mia>img{outline:3px dashed red}" });
  await page.locator("#b0").evaluate((e) => e.classList.add("mia"));
  await page.locator("#b0").hover();
  assert.equal(await page.locator("#b0 img").evaluate((e) => getComputedStyle(e).outlineStyle), "dashed");
  await page.locator("#b1").hover();
  assert.equal(await page.locator("#b1 img").evaluate((e) => getComputedStyle(e).outlineStyle), "solid", "senza la classe l'anello di sempre");
  await contesto.close();
});

const FILO = "rgb(222, 218, 208) 0px 0px 0px 1px"; // --linea, senza sfocatura
// orizzontale, verticale, quadrata, panoramica, altissima, piccola, senza foto
const MISTE = [[1500, 1000], [1000, 1500], [800, 800], [2000, 500], [500, 2000], [70, 90]];
const segni = `<span class="pill">Usata</span><span class="miniatura-n">2×</span>`;
const libere = () => `<div class="card pieno"><div class="miniature libere" data-scelta id="g">
  ${MISTE.map(([w, h], i) => `<button type="button" class="miniatura${i % 2 ? " usata" : " esclusa"}" id="m${i}" aria-pressed="true">${foto(w, h)}${i % 2 ? segni : '<span class="pill">Esclusa</span>'}<span class="miniatura-t">IMG_20261224_183455_panorama_notturno.jpg</span></button>`).join("")}
  <button type="button" class="miniatura" id="m6" aria-pressed="false"><span class="miniatura-vuota">Manca</span></button></div></div>`;

test("libere: proporzioni vere dentro il lato, centrate, e i segni stanno sulla foto e non si toccano", async () => {
  for (const w of [320, 390, 1440]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(w));
    await monta(page, libere());
    await caricate(page);
    const r = await page.evaluate(() => {
      const g = document.getElementById("g"), gs = getComputedStyle(g), q = g.getBoundingClientRect();
      const colonne = gs.gridTemplateColumns.split(" ").map(parseFloat), buco = parseFloat(gs.columnGap);
      const rett = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
      return { lato: Math.min(160, innerWidth * .34), largo: document.documentElement.scrollWidth,
        centri: colonne.map((c, i) => q.x + i * (c + buco) + c / 2),
        voci: [...g.querySelectorAll(".miniatura")].map((m) => {
          const f = m.firstElementChild.matches("input") ? m.children[1] : m.firstElementChild, b = rett(m), s = getComputedStyle(m, "::after");
          return { id: m.id, m: b, f: rett(f), fondo: getComputedStyle(f).backgroundColor, ombra: getComputedStyle(f).boxShadow,
            spunta: s.content === "none" ? null : { x: b.x + parseFloat(s.left), y: b.y + parseFloat(s.top), r: b.x + parseFloat(s.left) + parseFloat(s.width), b: b.y + parseFloat(s.top) + parseFloat(s.height) },
            pill: m.querySelector(".pill") && rett(m.querySelector(".pill")), n: m.querySelector(".miniatura-n") && rett(m.querySelector(".miniatura-n")) };
        }) };
    });
    assert.equal(r.largo, w);
    assert.ok(r.centri.length >= 2, `${w}: due per riga`);
    const dentro = (a, f) => a.x >= f.x - .5 && a.r <= f.r + .5 && a.y >= f.y - .5 && a.b <= f.b + .5;
    const tocca = (a, b) => a && b && a.x < b.r - .5 && b.x < a.r - .5 && a.y < b.b - .5 && b.y < a.b - .5;
    r.voci.forEach((v, i) => {
      const nome = `${w} ${v.id} ${JSON.stringify(v.f)}`;
      assert.ok(Math.abs(v.m.w - v.f.w) < 1, `${nome}: la miniatura è larga quanto la foto, ${v.m.w}`);
      assert.ok(Math.abs(v.m.x + v.m.w / 2 - r.centri[i % r.centri.length]) < 1, `${nome}: centrata`);
      assert.ok(v.f.w <= r.lato + .5 && v.f.h <= r.lato + .5, `${nome}: oltre il lato`);
      for (const [che, a] of [["spunta", v.spunta], ["pill", v.pill], ["conto", v.n]]) if (a) assert.ok(dentro(a, v.f), `${nome}: ${che} fuori dalla foto`);
      assert.ok(!tocca(v.spunta, v.pill) && !tocca(v.spunta, v.n) && !tocca(v.pill, v.n), `${nome}: segni che si toccano`);
      if (i < 3) assert.ok(Math.abs(v.f.w / v.f.h - MISTE[i][0] / MISTE[i][1]) < .02 && Math.abs(Math.max(v.f.w, v.f.h) - r.lato) < 1, `${nome}: proporzioni`);
      if (i < 5) assert.ok(v.f.w >= 67.5 && v.f.h >= 51.5, `${nome}: troppo sottile per i segni`);
      if (i === 5) assert.ok(v.f.w <= 70.5 && v.f.h <= 90.5, `${nome}: ingrandita`);
      if (i < 6) assert.deepEqual([v.fondo, v.ombra], ["rgba(0, 0, 0, 0)", FILO], `${nome}: un filo, senza sfocatura`);
      if (i === 6) assert.ok(Math.abs(v.f.w - r.lato) < 1 && Math.abs(v.f.h - r.lato) < 1 && v.fondo !== "rgba(0, 0, 0, 0)", `${nome}: la vuota resta un riquadro`);
    });
    assert.deepEqual(errori, []);
    await contesto.close();
  }
});

test("libere: le righe sono alte almeno il lato anche a foto non ancora arrivate; frecce su e giù per riga vera", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.route("**/mai-*", () => {});
  await monta(page, `<div style="width:460px"><div class="miniature libere" data-scelta style="--mini-lato:100px">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<button type="button" class="miniatura" id="m${i}" aria-pressed="false"><img alt="" loading="lazy" src="mai-${i}.jpg"></button>`).join("")}</div></div>`);
  const alte = () => page.evaluate(() => [m4.getBoundingClientRect().y + m4.offsetHeight / 2 - m0.getBoundingClientRect().y - m0.offsetHeight / 2, parseFloat(getComputedStyle(m0.parentElement).rowGap)]);
  const [passo, buco] = await alte();
  assert.ok(passo >= 100 + buco - .5, `${passo}`);
  await page.unroute("**/mai-*");
  // tre forme diverse in ogni riga, con didascalie di una e di più righe
  await monta(page, `<div style="width:460px"><div class="miniature libere" data-scelta style="--mini-lato:100px">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<button type="button" class="miniatura" id="m${i}" aria-pressed="false">${foto(...[[300, 200], [200, 600], [600, 200]][i % 3])}${i % 4 === 2 ? '<span class="miniatura-t">Una didascalia lunga che va su più righe</span>' : ""}</button>`).join("")}</div></div>`);
  await caricate(page);
  await page.locator("#m1").focus();
  for (const [tasto, qui] of [["ArrowDown", "m5"], ["ArrowUp", "m1"], ["ArrowRight", "m2"], ["ArrowDown", "m6"], ["ArrowRight", "m7"], ["ArrowUp", "m3"]]) {
    await page.keyboard.press(tasto);
    assert.equal(await fuoco(page), qui, tasto);
  }
  await contesto.close();
});

const az = (i) => `<button type="button" class="btn ib piccolo miniatura-az" id="az${i}" aria-label="Ingrandisci la foto ${i}"><svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#eye"/></svg></button>`;
const cella = (i, w, h) => `<div class="miniatura-c"><button type="button" class="miniatura usata" id="b${i}" aria-pressed="true">${foto(w, h)}<span class="pill">Usata</span></button>${az(i)}<div class="miniatura-t">Foto ${i} <button type="button" class="btn piccolo nudo" id="r${i}">Rimetti</button></div></div>`;
const celle = (classe, stile = "") => `<div class="card pieno"><div class="miniature ${classe}" data-scelta style="${stile}">${MISTE.map(([w, h], i) => cella(i, w, h)).join("")}</div></div>`;

test("miniatura-c: il secondo comando sta sulla foto in alto a destra, non copre spunta e parola, e non sceglie", async () => {
  for (const [w, classe, stile] of [[320, "", ""], [320, "libere", ""], [390, "libere", ""], [1440, "libere", ""], [1440, "piena", ""], [390, "", "--mini-lato:80px"], [390, "libere", "--mini-lato:80px"]]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(w));
    await monta(page, celle(classe, stile));
    await caricate(page);
    const nome = `${w} ${classe} ${stile}`;
    const r = await page.evaluate(() => [...document.querySelectorAll(".miniatura-c")].map((c) => {
      const m = c.querySelector(".miniatura"), b = m.getBoundingClientRect(), s = getComputedStyle(m, "::after"), a = c.querySelector(".miniatura-az");
      const rett = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
      return { c: rett(c), t: rett(c.querySelector(".miniatura-t")), f: rett(m.firstElementChild), az: rett(a), pill: rett(m.querySelector(".pill")), fondo: getComputedStyle(a).backgroundColor, ombra: getComputedStyle(a).boxShadow,
        spunta: { x: b.x + parseFloat(s.left), y: b.y + parseFloat(s.top), r: b.x + parseFloat(s.left) + parseFloat(s.width), b: b.y + parseFloat(s.top) + parseFloat(s.height) } };
    }));
    const dentro = (a, f) => a.x >= f.x - .5 && a.r <= f.r + .5 && a.y >= f.y - .5 && a.b <= f.b + .5;
    const tocca = (a, b) => a.x < b.r - .5 && b.x < a.r - .5 && a.y < b.b - .5 && b.y < a.b - .5;
    r.forEach((v, i) => {
      const n = `${nome} ${i} ${JSON.stringify(v)}`;
      for (const che of ["az", "spunta", "pill"]) assert.ok(dentro(v[che], v.f), `${n}: ${che} fuori dalla foto`);
      assert.ok(!tocca(v.az, v.spunta) && !tocca(v.az, v.pill) && !tocca(v.spunta, v.pill), `${n}: si toccano`);
      assert.ok(Math.abs(v.f.r - v.az.r - 4) < 1 && Math.abs(v.az.y - v.f.y - 4) < 1, `${n}: in alto a destra`);
      if (w < 760) assert.ok(v.az.r - v.az.x >= 43.9 && v.az.b - v.az.y >= 43.9, `${n}: bersaglio`);
      assert.ok(v.t.y >= v.f.b - .5 && v.t.x >= v.c.x - .5 && v.t.r <= v.c.r + .5, `${n}: didascalia`);
      assert.deepEqual([v.fondo, v.ombra], ["rgb(255, 255, 255)", FILO], `${n}: fondo pieno e filo`);
    });
    const esame = await page.evaluate(esamina, w < 760);
    assert.deepEqual([esame.piccoli, esame.largo, errori], [[], w, []], nome);
    await contesto.close();
  }
});

test("miniatura-c: il secondo comando non sceglie; frecce, ⌘A, ⇧ ed Esc come sempre", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await monta(page, `<div style="width:460px"><div class="miniature libere" data-scelta style="--mini-lato:100px">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => cella(i, 300, i % 2 ? 450 : 200).replace('aria-pressed="true"', 'aria-pressed="false"')).join("")}</div></div>`);
  await caricate(page);
  await page.evaluate(() => { window.premuti = []; document.addEventListener("click", (e) => { const b = e.target.closest(".miniatura-az, .miniatura-t .btn"); if (b) premuti.push(b.id); }); });
  await page.locator("#az1").click();
  await page.locator("#r2").click();
  await page.locator("#az3").click({ modifiers: ["Shift"] });
  assert.deepEqual([await page.evaluate(() => premuti), await gesti(page), await scelte(page, "main")], [["az1", "r2", "az3"], [], ""]);
  await page.locator("#b0").click();
  await page.locator("#b2").click({ modifiers: ["Shift"] });
  assert.equal(await scelte(page, "main"), "b0 b1 b2");
  await page.locator("#az5").focus();
  await page.keyboard.press("Control+a");
  assert.equal((await scelte(page, "main")).split(" ").length, 8);
  await page.keyboard.press("Escape");
  assert.equal(await scelte(page, "main"), "");
  await page.locator("#b0").focus();
  for (const [tasto, qui] of [["ArrowDown", "b4"], ["ArrowRight", "b5"], ["ArrowUp", "b1"], ["ArrowLeft", "b0"]]) {
    await page.keyboard.press(tasto);
    assert.equal(await fuoco(page), qui, tasto);
  }
  await contesto.close();
});

test("a 75 px il conto da solo si legge intero, sta sulla foto e non tocca la spunta", async () => {
  for (const [w, hash] of [[390, ""], [390, "#grande"], [1440, "#compatta"]]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + hash), misure(w));
    const voce = (w, h) => `<button type="button" class="miniatura usata" aria-pressed="true">${foto(w, h)}<span class="miniatura-n">1×</span></button>`;
    await monta(page, ["", "piena", "libere"].map((c) => `<div class="miniature ${c}" style="--mini-lato:75px;width:75px">${voce(300, 200)}${voce(200, 300)}${voce(100, 600)}</div>`).join(""));
    await caricate(page);
    const guasti = await page.evaluate(() => [...document.querySelectorAll(".miniatura")].flatMap((m, i) => {
      const n = m.querySelector(".miniatura-n"), q = n.getBoundingClientRect(), f = m.firstElementChild.getBoundingClientRect(), b = m.getBoundingClientRect(), s = getComputedStyle(m, "::after");
      const out = [];
      if (n.scrollWidth > n.clientWidth) out.push(`${i}: tagliato ${n.scrollWidth} su ${n.clientWidth}`);
      if (q.left < f.left - .5 || q.right > f.right + .5 || q.top < f.top - .5 || q.bottom > f.bottom + .5) out.push(`${i}: fuori dalla foto`);
      if (q.left < b.left + parseFloat(s.left) + parseFloat(s.width)) out.push(`${i}: tocca la spunta`);
      return out;
    }));
    assert.deepEqual(guasti, [], `${w}${hash}`);
    await contesto.close();
  }
});

// due gruppi da 6 e 3 foto; il secondo titolo è una parola lunghissima, il terzo gruppo non ha foto
const voceG = (i) => `<button type="button" class="miniatura" id="b${i}" aria-pressed="false">${foto(300, 200)}</button>`;
const gruppo = (id, titolo, voci) => `<div class="miniature-gruppo" id="${id}"><h3 class="scheda-t">${titolo}</h3>${voci.map(voceG).join("")}</div>`;
const gruppi = (classe, stile = "") => `<div class="miniature ${classe}" data-scelta id="g" style="${stile}">${gruppo("g1", "Sabato", [0, 1, 2, 3, 4, 5])}${gruppo("g2", "Precipitevolissimevolmente".repeat(4), [6, 7, 8])}${gruppo("g3", "Vuoto", [])}</div>`;

test("a gruppi: il titolo è alto quanto il testo, le colonne sono quelle della griglia, niente esce", async () => {
  for (const w of [320, 1440]) {
    for (const classe of ["", "piena", "libere"]) {
      const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), misure(w));
      await monta(page, gruppi(classe));
      await caricate(page);
      const r = await page.evaluate(() => {
        const g = document.getElementById("g"), q = g.getBoundingClientRect(), s = getComputedStyle(g);
        const colonne = s.gridTemplateColumns.split(" ").map(parseFloat), buco = parseFloat(s.columnGap);
        const rett = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, w: b.width, h: b.height }; };
        return { largo: document.documentElement.scrollWidth, sporge: g.scrollWidth - g.clientWidth, x: q.x, w: q.width,
          centri: colonne.map((c, i) => q.x + i * (c + buco) + c / 2), lato: Math.min(160, innerWidth * .34),
          titoli: [...g.querySelectorAll("h3")].map((h) => ({ ...rett(h), riga: parseFloat(getComputedStyle(h).lineHeight) })),
          voci: [...g.querySelectorAll(".miniatura")].map(rett), sotto: q.bottom - document.getElementById("g3").getBoundingClientRect().bottom };
      });
      const nome = `${w} ${classe}`;
      assert.deepEqual([r.largo, r.sporge, errori], [w, 0, []], nome);
      r.titoli.forEach((t, i) => assert.ok(Math.abs(t.x - r.x) < 1 && Math.abs(t.w - r.w) < 1 && (i === 1 || Math.abs(t.h - t.riga) < 1), `${nome}: titolo ${i} ${JSON.stringify(t)}`));
      assert.ok(Math.abs(r.sotto) < 1, `${nome}: sotto il gruppo senza foto restano ${r.sotto} px`);
      r.voci.forEach((v, i) => {
        const colonna = (i < 6 ? i : i - 6) % r.centri.length;
        assert.ok(Math.abs(v.x + v.w / 2 - r.centri[colonna]) < 1, `${nome}: foto ${i} fuori colonna`);
      });
      await contesto.close();
    }
  }
});

test("a gruppi: ⇧clic, ⌘A e freccia giù passano da un gruppo all'altro; in libere le righe del gruppo tengono il lato", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.route("**/mai-*", () => {});
  // quattro colonne: b0 b1 b2 b3 / b4 b5, poi b6 b7 b8
  await monta(page, `<div style="width:460px">${gruppi("libere", "--mini-lato:100px")}</div>`);
  await caricate(page);
  await page.locator("#b4").click();
  await page.locator("#b7").click({ modifiers: ["Shift"] });
  assert.equal(await scelte(page), "b4 b5 b6 b7");
  await page.keyboard.press("Control+a");
  assert.equal(await scelte(page), "b0 b1 b2 b3 b4 b5 b6 b7 b8");
  await page.locator("#b5").focus();
  for (const [tasto, qui] of [["ArrowDown", "b7"], ["ArrowUp", "b5"], ["ArrowRight", "b6"], ["ArrowLeft", "b5"]]) {
    await page.keyboard.press(tasto);
    assert.equal(await fuoco(page), qui, tasto);
  }
  const alta = await page.evaluate(() => { b6.firstElementChild.src = "mai-1.jpg"; b7.firstElementChild.src = "mai-2.jpg"; b8.firstElementChild.src = "mai-3.jpg";
    g2.querySelectorAll("img").forEach((i) => { i.removeAttribute("width"); i.removeAttribute("height"); }); return b6.parentElement.offsetHeight - g2.querySelector("h3").offsetHeight; });
  assert.ok(alta >= 100, `foto non arrivate: ${alta}`);
  await contesto.close();
});

test("a gruppi: il titolo sta più vicino alle sue foto che al gruppo prima, anche in card pieno e dopo un gruppo nascosto", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  for (const scheda of ["card", "card pieno"]) for (const classe of ["", "libere"]) {
    await monta(page, `<div class="${scheda}">${gruppi(classe, "--mini-lato:100px")}</div>`);
    const r = await page.evaluate(() => {
      const y = (e) => e.getBoundingClientRect(), g = (id) => y(document.getElementById(id));
      const sopra = g("g2").y - g("g1").bottom, t = document.querySelector("#g2>h3"), sotto = parseFloat(getComputedStyle(t).marginBottom) + parseFloat(getComputedStyle(t.parentElement).rowGap);
      document.getElementById("g1").hidden = true;
      return { sopra, sotto, cima: g("g2").y - g("g").y };
    });
    assert.deepEqual(r, { sopra: 32, sotto: 16, cima: 0 }, `${scheda} ${classe}`);
  }
  await contesto.close();
});
