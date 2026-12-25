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
