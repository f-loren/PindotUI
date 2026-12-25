// Riquadro a comparsa: il lavoro è del browser; qui si prova che la libreria non glielo rompa e che il posto sia giusto.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RADICE, avvia, misure, apri, esamina } = require("./aiuto");

const PAGINA = "prove/pagine/riquadro.html";
const CAMPIONE = "campionario/pezzi/riquadro.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const vai = (larghezza, altro, hash = "") => apri(amb.browser, amb.url(PAGINA + hash), misure(larghezza, altro));
const aperto = (page, id) => page.evaluate((id) => document.getElementById(id).matches(":popover-open"), id);
const fuoco = (page) => page.evaluate(() => document.activeElement.id);
const fermo = (page) => page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
async function tocca(page, selettore) { await page.click(selettore); await fermo(page); }
// finita l'uscita: finché è disegnato il browser ricorda il lato di prima
async function esc(page) { await page.keyboard.press("Escape"); await fermo(page); }
// sposta il comando «c» e restituisce le due scatole
async function scatole(page, x, y, id = "r1", comando = "c") {
  await page.evaluate(([x, y, comando]) => Object.assign(document.getElementById(comando).style, { position: "fixed", zIndex: 999, left: x + "px", top: y + "px" }), [x, y, comando]);
  await tocca(page, "#" + comando);
  return page.evaluate(([id, comando]) => {
    const q = (e) => { const r = document.getElementById(e).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const m = document.getElementById(id);
    return { r: q(id), c: q(comando), scorre: m.scrollHeight > m.clientHeight + 1, origine: m.style.transformOrigin, vw: document.documentElement.clientWidth, vh: innerHeight };
  }, [id, comando]);
}
const riempi = (page, id, n) => page.evaluate(([id, n]) => {
  const piede = document.querySelector("#" + id + " .riquadro-foot");
  for (let i = 0; i < n; i++) piede.insertAdjacentHTML("beforebegin", `<label class="opt"><input type="checkbox"><span>Voce ${i}</span></label>`);
}, [id, n]);

for (const w of [360, 1440]) {
  test(`${w} px: si apre col comando, si chiude con Chiudi, Esc e tocco fuori; il fuoco torna e il testo resta`, async () => {
    const { page, contesto, errori } = await vai(w);
    assert.equal(await page.isVisible("#r1"), false, "chiuso non si vede");
    await tocca(page, "#c");
    assert.equal(await aperto(page, "r1"), true);
    await page.fill("#nome", "Rossi");
    await tocca(page, "#chiudi");
    assert.equal(await page.isVisible("#r1"), false);
    assert.equal(await fuoco(page), "c", "con Chiudi il fuoco torna al comando");
    await tocca(page, "#c");
    assert.equal(await page.inputValue("#nome"), "Rossi");
    await page.focus("#nome");
    await page.keyboard.press("Escape");
    assert.equal(await aperto(page, "r1"), false);
    assert.equal(await fuoco(page), "c", "con Esc il fuoco torna al comando");
    await tocca(page, "#c");
    await page.mouse.click(w - 5, 700);
    assert.equal(await aperto(page, "r1"), false);
    await tocca(page, "#c");
    await tocca(page, "#c");
    assert.equal(await aperto(page, "r1"), false, "il secondo clic chiude");
    assert.deepEqual(errori, []);
    await contesto.close();
  });

  test(`${w} px: accanto al comando a ogni bordo, a 8 px dallo schermo`, async () => {
    const { page, contesto } = await vai(w);
    const posti = { "alto a sinistra": [8, 8], "alto a destra": [w - 90, 8], "basso a sinistra": [8, 790], "basso a destra": [w - 90, 790], "in mezzo": [w / 2 - 40, 400], "sul margine": [0, 400] };
    for (const [nome, [x, y]] of Object.entries(posti)) {
      const s = await scatole(page, x, y);
      assert.ok(s.r.l >= (nome === "sul margine" ? 0 : 7.9) && s.r.r <= s.vw - 7.9 && s.r.t >= 7.9 && s.r.b <= s.vh - 7.9, `${nome}: fuori ${JSON.stringify(s)}`);
      const sopra = y > 700;
      assert.ok(Math.abs(sopra ? s.c.t - s.r.b - 4 : s.r.t - s.c.b - 4) < 1, `${nome}: non sta ${sopra ? "sopra" : "sotto"} a 4 px ${JSON.stringify(s)}`);
      if (nome.endsWith("sinistra") || nome === "sul margine") assert.ok(Math.abs(s.r.l - s.c.l) < 1, `${nome}: non allineato all'inizio`);
      if (nome.endsWith("a destra")) assert.ok(Math.abs(s.r.r - s.c.r) < 1, `${nome}: non allineato alla fine`);
      if (nome === "in mezzo" && w > 500) assert.ok(Math.abs(s.r.l - s.c.l) < 1, "in mezzo, con posto, allineato all'inizio");
      const scarto = s.r.l + s.r.w / 2 - s.c.l - s.c.w / 2;
      assert.equal(s.origine, `${Math.abs(scarto) < 2 ? "center" : scarto < 0 ? "right" : "left"} ${sopra ? "bottom" : "top"}`, `${nome}: entra dal lato del comando`);
      await esc(page);
    }
    await contesto.close();
  });

  test(`${w} px: più alto dello schermo scorre dentro, il piede resta, il campo col fuoco non ci finisce sotto`, async () => {
    const { page, contesto } = await vai(w);
    await riempi(page, "r1", 30);
    for (const [x, y] of [[8, 8], [8, 790], [8, 400], [8, 600]]) {
      const s = await scatole(page, x, y);
      assert.ok(s.scorre, "non scorre");
      assert.ok(s.r.h >= s.vh * 0.4 - 1, `schiacciato dalla parte senza posto: ${s.r.h}`);
      assert.ok(s.r.t >= 7.9 && s.r.b <= s.vh - 7.9, `fuori: ${JSON.stringify(s)}`);
      assert.ok(s.r.b <= s.c.t || s.r.t >= s.c.b, "copre il comando");
      assert.ok(await page.evaluate(() => { const f = document.querySelector("#r1 .riquadro-foot").getBoundingClientRect(), r = r1.getBoundingClientRect(); return Math.abs(f.bottom - r.bottom) < 1; }), "il piede non è in fondo");
      await esc(page);
    }
    await tocca(page, "#c");
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const [campo, piede] = await page.evaluate(() => [document.activeElement.closest(".opt")?.getBoundingClientRect().bottom ?? 0, document.querySelector("#r1 .riquadro-foot").getBoundingClientRect().top]);
      assert.ok(campo <= piede + 0.5, `Tab ${i}, sotto il piede: ${campo} > ${piede}`);
    }
    await contesto.close();
  });
}

test("schermo basso: resta dentro e il piede scorre con il resto", async () => {
  const { page, contesto } = await vai(360, { viewport: { width: 740, height: 340 } });
  await riempi(page, "r1", 10);
  const s = await scatole(page, 300, 150);
  assert.ok(s.r.t >= 0 && s.r.b <= s.vh, JSON.stringify(s));
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#r1 .riquadro-foot")).position), "static");
  await contesto.close();
});

test("la pagina scorre col riquadro aperto: resta attaccato al comando", async () => {
  const { page, contesto } = await vai(1440);
  await tocca(page, "#c");
  const stacco = () => page.evaluate(() => r1.getBoundingClientRect().top - c.getBoundingClientRect().bottom);
  assert.ok(Math.abs(await stacco() - 4) < 1);
  await page.mouse.wheel(0, 80);
  await page.waitForFunction(() => scrollY >= 80);
  await page.waitForTimeout(100);
  assert.ok(Math.abs(await stacco() - 4) < 1, "si è staccato");
  assert.equal(await aperto(page, "r1"), true);
  await contesto.close();
});

test("il comando nella barra: sul telefono sta in basso e il riquadro va sopra", async () => {
  const { page, contesto } = await vai(360);
  await tocca(page, "#cb");
  const s = await page.evaluate(() => ({ r: rb.getBoundingClientRect().toJSON(), c: cb.getBoundingClientRect().toJSON(), vw: document.documentElement.clientWidth }));
  assert.ok(s.c.top > 700, "il comando non è in basso");
  assert.ok(s.r.bottom <= s.c.top && s.r.left >= 7.9 && s.r.right <= s.vw - 7.9, JSON.stringify(s));
  await contesto.close();
});

test("un comando nato dopo apre e posiziona il suo riquadro", async () => {
  const { page, contesto } = await vai(1440);
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<button type="button" id="nuovo" popovertarget="rn" style="position:fixed;left:600px;top:200px">Nuovo</button><div class="riquadro" id="rn" popover role="dialog" aria-label="Nuovo"><p>Nato dopo</p></div>'));
  await tocca(page, "#nuovo");
  const s = await page.evaluate(() => [rn.getBoundingClientRect().left - nuovo.getBoundingClientRect().left, rn.getBoundingClientRect().top - nuovo.getBoundingClientRect().bottom, rn.style.transformOrigin]);
  assert.deepEqual(s.map((v) => typeof v === "number" ? Math.round(v) : v), [0, 4, "left top"]);
  await contesto.close();
});

test("il comando è annunciato aperto e chiuso", async () => {
  const { page, contesto } = await vai(1440);
  const cdp = await contesto.newCDPSession(page);
  const esteso = async () => {
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#c" });
    const { nodes: [n] } = await cdp.send("Accessibility.getPartialAXTree", { nodeId, fetchRelatives: false });
    return n.properties.find((p) => p.name === "expanded")?.value.value;
  };
  assert.equal(await esteso(), false);
  await tocca(page, "#c");
  assert.equal(await esteso(), true);
  await contesto.close();
});

test("Tab entra dal comando ed esce; da tastiera non si muove, col clic sì", async () => {
  const { page, contesto } = await vai(1440);
  await page.focus("#c");
  await page.keyboard.press("Enter");
  assert.equal(await aperto(page, "r1"), true);
  assert.equal(await page.evaluate(() => r1.getAnimations().length), 0, "da tastiera niente movimento");
  assert.equal(await fuoco(page), "c", "il fuoco resta sul comando: nessuna tastiera si apre");
  const giro = [];
  for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); giro.push(await fuoco(page)); }
  assert.deepEqual(giro, ["nome", "q", "chiudi", "dopo"]);
  await page.keyboard.press("Escape");
  assert.equal(await aperto(page, "r1"), false, "Esc chiude anche da fuori");
  await page.click("#c");
  assert.ok(await page.evaluate(() => r1.getAnimations().length) > 0, "col clic entra con la transizione");
  await contesto.close();
});

test("una ricerca dentro: il primo Esc la svuota e il riquadro resta aperto", async () => {
  const { page, contesto } = await vai(1440);
  await tocca(page, "#c");
  await page.fill("#q", "abc");
  await page.press("#q", "Escape");
  assert.deepEqual([await page.inputValue("#q"), await aperto(page, "r1")], ["", true]);
  await contesto.close();
});

for (const [come, w] of [["col mouse", 1440], ["col dito", 360]]) {
  test(`un menu dentro (${come}): si apre, si sceglie e il riquadro resta aperto`, async () => {
    const { page, contesto, errori } = await vai(w);
    await tocca(page, "#c2");
    await tocca(page, "#tend");
    assert.equal(await page.locator("#m1 .menu-v").first().isVisible(), true);
    assert.equal(await aperto(page, "r2"), true);
    await tocca(page, "#m1 .menu-v >> nth=1");
    await page.waitForFunction(() => !m1.open && !m1.matches(":popover-open"));
    assert.equal(await aperto(page, "r2"), true);
    assert.deepEqual(errori, []);
    await contesto.close();
  });

  test(`dentro una finestra (${come}): si vede, si tocca, Esc chiude solo il riquadro`, async () => {
    const { page, contesto } = await vai(w);
    await tocca(page, "#cf");
    await tocca(page, "#c3");
    assert.equal(await page.evaluate(() => { const r = ok3.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === ok3; }), true, "coperto");
    await page.fill("#nota", "x");
    await page.keyboard.press("Escape");
    assert.deepEqual([await aperto(page, "r3"), await page.evaluate(() => f1.open)], [false, true]);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => f1.open), false);
    await contesto.close();
  });
}

test("campo non valido ed elenco degli errori: restano nel riquadro, dentro lo schermo", async () => {
  const { page, contesto } = await vai(360);
  await page.evaluate(() => document.querySelector(".bar").remove()); // il suo scroll-padding terrebbe comunque il riquadro in basso
  await tocca(page, "#c4");
  await tocca(page, "#salva");
  await page.waitForSelector("#r4 .err.blocco");
  await page.waitForTimeout(200);
  assert.equal(await aperto(page, "r4"), true);
  const s = await page.evaluate(() => ({ r: r4.getBoundingClientRect().toJSON(), e: r4.querySelector(".err.blocco").getBoundingClientRect().toJSON(), vh: innerHeight }));
  assert.ok(s.r.top >= 7.9 && s.r.bottom <= s.vh - 7.9, JSON.stringify(s));
  assert.ok(s.e.top >= s.r.top && s.e.bottom <= s.r.bottom, "l'elenco non si vede");
  await page.click("#r4 .err.blocco a");
  assert.deepEqual([await fuoco(page), await aperto(page, "r4")], ["titolo", true]);
  await contesto.close();
});

test("senza script: apre, posiziona e chiude", async () => {
  const { page, contesto } = await vai(360, { javaScriptEnabled: false });
  await page.click("#c");
  await page.waitForTimeout(300);
  assert.equal(await page.locator("#nome").isVisible(), true);
  const a = await page.locator("#c").boundingBox(), r = await page.locator("#r1").boundingBox();
  assert.ok(Math.abs(r.y - a.y - a.height - 4) < 1 && r.x >= 7.9 && r.x + r.width <= 352.1, JSON.stringify([a, r]));
  await page.click("#chiudi");
  await page.waitForTimeout(300);
  assert.equal(await page.locator("#nome").isVisible(), false);
  await contesto.close();
});

test("senza l'ancoraggio del browser resta al centro e si usa", async () => {
  const contesto = await amb.browser.newContext(misure(360));
  const page = await contesto.newPage();
  const css = fs.readFileSync(path.join(RADICE, "pindot/pindot.css"), "utf8");
  assert.ok(css.includes("@supports (position-area:bottom)"));
  await page.route("**/pindot.css", (r) => r.fulfill({ contentType: "text/css", body: css.replace("@supports (position-area:bottom)", "@supports (position-area:nessuno)") }));
  await page.goto(amb.url(PAGINA));
  await riempi(page, "r1", 30);
  await page.click("#c");
  await page.waitForTimeout(300);
  const r = await page.locator("#r1").boundingBox();
  assert.ok(Math.abs(r.x + r.width / 2 - 180) < 1 && Math.abs(r.y + r.height / 2 - 422) < 1 && r.y >= 7.9, JSON.stringify(r));
  await page.click("#chiudi");
  assert.equal(await aperto(page, "r1"), false);
  await contesto.close();
});

test("esce più in fretta di come entra, senza spostarsi", async () => {
  const { page, contesto } = await vai(1440);
  await tocca(page, "#c");
  const r = await page.evaluate(async () => {
    const prima = r1.getBoundingClientRect().left;
    r1.hidePopover();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const durate = r1.getAnimations().map((a) => a.effect.getTiming().duration);
    const s = getComputedStyle(r1);
    return { scarto: Math.abs(r1.getBoundingClientRect().left - prima), display: s.display, direzione: s.flexDirection, durata: Math.max(0, ...durate) };
  });
  assert.deepEqual([r.display, r.direzione], ["flex", "column"], "sparisce di colpo, o il contenuto si affianca mentre esce");
  assert.ok(r.durata > 0 && r.durata < 160, `durata ${r.durata}`);
  assert.ok(r.scarto < 12, `si è spostato di ${r.scarto}`); // la scala sola sposta di pochi px
  await contesto.close();
});

test("movimento ridotto: solo dissolvenza", async () => {
  const { page, contesto } = await vai(1440, { reducedMotion: "reduce" });
  await page.click("#c");
  const cambia = await page.evaluate(() => r1.getAnimations().map((a) => a.transitionProperty));
  assert.ok(cambia.includes("opacity") && !cambia.includes("transform"), cambia.join());
  assert.ok(!(await page.evaluate(() => getComputedStyle(r1).transitionProperty)).includes("transform"));
  await contesto.close();
});

test("trasparenza ridotta: bianco pieno; colori forzati: ha un bordo", async () => {
  const { page, contesto } = await vai(1440);
  await tocca(page, "#c");
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  assert.deepEqual(await page.evaluate(() => [getComputedStyle(r1).backgroundColor, getComputedStyle(r1).backdropFilter]), ["rgb(255, 255, 255)", "none"]);
  await page.emulateMedia({ forcedColors: "active" });
  assert.equal(await page.evaluate(() => getComputedStyle(r1).borderTopWidth), "1px");
  await contesto.close();
});

// ----- Invio, fuoco dopo una finestra, piede a capo, campi in un riquadro chiuso, colori forzati, bersagli -----

for (const w of [360, 1440]) {
  test(`${w} px: Invio in un campo non ricarica la pagina (campionario e codice da copiare)`, async () => {
    const { page, contesto } = await apri(amb.browser, amb.url(CAMPIONE), misure(w));
    const prova = async (comando, campo, casella) => {
      await tocca(page, `[popovertarget="${comando}"]`);
      await page.click(casella);
      await page.fill(campo, "Rossi");
      await page.press(campo, "Enter");
      await page.waitForTimeout(300);
      assert.equal(page.url(), amb.url(CAMPIONE), "ha inviato il modulo");
      assert.deepEqual([await aperto(page, comando), await page.inputValue(campo)], [true, "Rossi"]);
      await esc(page);
    };
    await prova("r-filtri", "#r-filtri input[type=search]", "#r-filtri .opt >> nth=1");
    await page.evaluate(() => { document.querySelector("main").innerHTML = document.querySelector(".cam-codice code").textContent; });
    await prova("r1", "#r1 input[name=nome]", "#r1 .opt");
    await contesto.close();
  });

  for (const come of ["Annulla", "Esc"]) {
    test(`${w} px: una finestra aperta dal riquadro, chiusa con ${come}, ridà il fuoco al comando del riquadro`, async () => {
      const { page, contesto, errori } = await vai(w);
      await page.evaluate(() => {
        r1.insertAdjacentHTML("beforeend", '<button type="button" class="btn" data-foglio="fe" id="el">Elimina</button>');
        document.body.insertAdjacentHTML("beforeend", '<dialog class="foglio" id="fe" aria-label="Elimina"><h2 class="sh-t">Elimina</h2><div class="sh-foot"><button type="button" class="btn" data-chiudi id="an">Annulla</button></div></dialog>');
      });
      if (come === "Esc") { await page.focus("#c"); await page.keyboard.press("Enter"); await page.focus("#el"); await page.keyboard.press("Enter"); }
      else { await tocca(page, "#c"); await tocca(page, "#el"); }
      await fermo(page);
      assert.equal(await page.evaluate(() => fe.open), true);
      if (come === "Esc") await page.keyboard.press("Escape"); else await page.click("#an");
      await page.waitForFunction(() => !fe.open);
      await page.waitForTimeout(100);
      assert.equal(await fuoco(page), "c");
      assert.deepEqual(errori, []);
      await contesto.close();
    });
  }

  test(`${w} px: col piede andato a capo il campo col fuoco non ci finisce sotto`, async () => {
    for (const nomi of [["Azzera i filtri", "Mostra i risultati"], ["Azzera i filtri", "Mostra i risultati", "Salva come vista"]]) {
      const { page, contesto } = await vai(w);
      await riempi(page, "r1", 14);
      await page.evaluate((nomi) => { document.querySelector("#r1 .riquadro-foot").innerHTML = nomi.map((n) => `<button type="button" class="btn">${n}</button>`).join(""); }, nomi);
      await tocca(page, "#c");
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press("Tab");
        const d = await page.evaluate(() => (document.activeElement.closest("#r1 .opt")?.getBoundingClientRect().bottom ?? 0) - document.querySelector("#r1 .riquadro-foot").getBoundingClientRect().top);
        assert.ok(d <= 0.5, `${nomi.length} pulsanti, Tab ${i}: sotto il piede di ${d}`);
      }
      await contesto.close();
    }
  });

  test(`${w} px: dall'elenco degli errori si apre il riquadro chiuso, anche col comando lontano`, async () => {
    const { page, contesto, errori } = await vai(w);
    await page.evaluate(() => {
      document.body.innerHTML = '<form data-errori action="riquadro.html"><button class="btn" id="s">Salva</button><div style="height:1600px"></div><button type="button" class="btn" popovertarget="ra" id="ca">Altro</button><div class="riquadro" id="ra" popover role="dialog" aria-label="Altro"><label class="fld"><span class="fld-l">Nome</span><input class="inp" id="na" name="na" required></label></div></form>';
    });
    await page.click("#s");
    await page.click(".err.blocco a");
    await page.waitForTimeout(400);
    assert.deepEqual([await aperto(page, "ra"), await fuoco(page)], [true, "na"]);
    const r = await page.evaluate(() => ({ t: na.getBoundingClientRect().top, b: na.getBoundingClientRect().bottom, vh: innerHeight }));
    assert.ok(r.t >= 0 && r.b <= r.vh, `il campo è fuori dallo schermo: ${JSON.stringify(r)}`);
    assert.deepEqual(errori, []);
    await contesto.close();
  });

  test(`${w} px: colori forzati, spuntare un'opzione non ne cambia la misura`, async () => {
    const { page, contesto } = await vai(w, { forcedColors: "active" });
    await riempi(page, "r1", 2);
    await tocca(page, "#c");
    const misura = () => page.$$eval("#r1 .opt", (o) => o.map((e) => [e.getBoundingClientRect().height, e.querySelector("span").getBoundingClientRect().left]));
    const prima = await misura();
    await page.click("#r1 .opt >> nth=0");
    assert.deepEqual(await misura(), prima);
    await contesto.close();
  });
}

for (const w of [360, 1440]) {
  test(`${w} px: dentro un riquadro l'elenco degli errori e l'arrivo sul campo non scorrono la pagina dietro`, async () => {
    const { page, contesto, errori } = await vai(w);
    const campo = (i, altro = "") => `<label class="fld"><span class="fld-l">Campo ${i}</span><input class="inp" id="n${i}" name="n${i}" ${altro}></label>`;
    for (const [campi, sopra] of [[[0, 1, 2, 3, 4, 5, 6, 7], 500], [[0], 330]]) {
      await page.evaluate(([html, sopra]) => {
        document.body.innerHTML = `<div style="height:${sopra}px"></div><button type="button" class="btn" popovertarget="ra" id="ca">Altro</button><div class="riquadro" id="ra" popover role="dialog" aria-label="Altro"><form data-errori action="riquadro.html">${html}<div class="riquadro-foot"><button class="btn" id="s">Salva</button></div></form></div><div style="height:2000px"></div>`;
      }, [campi.map((i) => campo(i, i === 0 || i === 7 ? "required" : "")).join(""), sopra]);
      await page.evaluate(() => scrollTo(0, 300));
      await tocca(page, "#ca");
      await page.click("#s");
      await page.waitForSelector("#ra .err.blocco");
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => scrollY), 300, `${campi.length} campi, elenco`);
      assert.ok(await page.evaluate(() => { const e = ra.querySelector(".err.blocco").getBoundingClientRect(), r = ra.getBoundingClientRect(); return e.top >= r.top && e.bottom <= r.bottom; }), "l'elenco non si vede");
      const quanti = await page.locator("#ra .err.blocco a").count();
      for (let i = quanti - 1; i >= 0; i--) {
        await page.locator("#ra .err.blocco a").nth(i).evaluate((a) => a.click());
        await page.waitForTimeout(150);
        const d = await page.evaluate(() => { const c = document.activeElement.getBoundingClientRect(), r = ra.getBoundingClientRect(); return { y: scrollY, in: c.top >= r.top && c.bottom <= r.bottom && c.top >= 0 && c.bottom <= innerHeight, id: document.activeElement.id }; });
        assert.deepEqual(d, { y: 300, in: true, id: i ? "n7" : "n0" }, `${campi.length} campi, voce ${i}`);
        assert.ok(await page.evaluate(() => document.getElementById(document.activeElement.getAttribute("aria-describedby")).getBoundingClientRect().bottom <= ra.querySelector(".riquadro-foot").getBoundingClientRect().top + 0.5), `voce ${i}: la riga d'errore è sotto il piede`);
      }
      await esc(page);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

for (const w of [360, 1440]) {
  test(`${w} px: finestra dentro un riquadro: l'elenco degli errori si vede nella finestra, e chiusa il fuoco torna a chi l'ha aperta`, async () => {
    const { page, contesto, errori } = await vai(w);
    await page.evaluate(() => {
      const campi = Array.from({ length: 12 }, (_, i) => `<label class="fld"><span class="fld-l">Campo ${i}</span><input class="inp" id="w${i}" ${i === 0 || i === 11 ? "required" : ""}></label>`).join("");
      r1.insertAdjacentHTML("beforeend", '<button type="button" class="btn" data-foglio="fw" id="apw">Nuovo</button>' +
        `<dialog class="foglio" id="fw" aria-label="Nuovo"><form data-errori action="riquadro.html"><h2 class="sh-t">Nuovo</h2><div class="sh-body">${campi}</div><div class="sh-foot"><button type="button" class="btn" data-chiudi id="anw">Annulla</button><button class="btn" id="sw">Salva</button></div></form></dialog>`);
    });
    await tocca(page, "#c");
    await tocca(page, "#apw");
    await page.evaluate(() => { fw.querySelector(".sh-body").scrollTop = 9999; });
    await page.click("#sw");
    await page.waitForSelector("#fw .err.blocco");
    await page.waitForTimeout(200);
    const s = await page.evaluate(() => ({ e: fw.querySelector(".err.blocco").getBoundingClientRect().toJSON(), b: fw.querySelector(".sh-body").getBoundingClientRect().toJSON() }));
    assert.ok(s.e.top >= s.b.top - 0.5 && s.e.bottom <= s.b.bottom + 0.5, `l'elenco non si vede: ${JSON.stringify(s)}`);
    await page.click("#anw");
    await page.waitForTimeout(100);
    assert.deepEqual([await fuoco(page), await aperto(page, "r1")], ["apw", true]);
    assert.deepEqual(errori, []);
    await contesto.close();
  });

  for (const muto of [false, true]) test(`${w} px: finestra nel riquadro che ne apre una fuori: il riquadro si chiude e non resta una finestra invisibile a bloccare la pagina${muto ? " (anche se il browser non lo dice, come Safari)" : ""}`, async () => {
    const { page, contesto, errori } = await vai(w);
    await page.evaluate(() => {
      const piede = '<div class="sh-foot"><button type="button" class="btn" data-chiudi>Chiudi</button></div>';
      r1.insertAdjacentHTML("beforeend", '<button type="button" class="btn" data-foglio="fa" id="apa">Nuovo</button>' +
        `<dialog class="foglio" id="fa" aria-label="Nuovo"><div class="sh-body"><input class="inp" id="testo"><button type="button" class="btn" data-foglio="fb" id="apb">Sicuro?</button></div>${piede}</dialog>`);
      document.body.insertAdjacentHTML("beforeend", `<dialog class="foglio" id="fb" aria-label="Sicuro">${piede}</dialog>`);
    });
    await tocca(page, "#c");
    await tocca(page, "#apa");
    await page.fill("#testo", "Rossi");
    // WebKit chiude il riquadro senza «beforetoggle» né «toggle»
    if (muto) await page.evaluate(() => ["beforetoggle", "toggle"].forEach((t) => addEventListener(t, (e) => { if (e.newState === "closed") e.stopImmediatePropagation(); }, true)));
    await tocca(page, "#apb");
    await tocca(page, "#fb [data-chiudi]");
    await page.waitForTimeout(100);
    assert.deepEqual(await page.evaluate(() => [document.querySelectorAll("dialog:modal").length, r1.matches(":popover-open"), testo.value]), [0, false, "Rossi"]);
    assert.equal(await fuoco(page), "c");
    await tocca(page, "#c");
    assert.equal(await aperto(page, "r1"), true, "la pagina risponde");
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

// WebKit non dà il fuoco ai pulsanti cliccati: lo perde anche chi l'aveva
for (const w of [360, 1440]) {
  test(`${w} px: se il clic non dà il fuoco (Safari), chiuso con Esc o col suo Chiudi torna al comando; toccando un altro comando no`, async () => {
    const { page, contesto, errori } = await vai(w);
    await page.evaluate(() => addEventListener("mousedown", (e) => { if (e.target.closest("button")) { e.preventDefault(); document.activeElement.blur(); } }, true));
    for (const [nome, chiudi] of [["Chiudi", () => tocca(page, "#chiudi")], ["Esc", () => esc(page)], ["il comando", () => tocca(page, "#c")]]) {
      await page.evaluate(() => document.activeElement.blur());
      await tocca(page, "#c");
      assert.deepEqual([await aperto(page, "r1"), await fuoco(page)], [true, ""], "l'imitazione non regge");
      await chiudi();
      await page.waitForTimeout(50);
      assert.deepEqual([await aperto(page, "r1"), await fuoco(page)], [false, "c"], nome);
    }
    await page.evaluate(() => document.activeElement.blur());
    await tocca(page, "#c");
    await tocca(page, "#dopo");
    await page.waitForTimeout(50);
    assert.deepEqual([await aperto(page, "r1"), await fuoco(page)], [false, ""], "il fuoco è tornato anche se si è scelto altro");
    assert.deepEqual(errori, []);
    await contesto.close();
  });
}

test("il fuoco che l'app porta a una regione che contiene il comando, chiudendo il riquadro, resta lì", async () => {
  const { page, contesto, errori } = await vai(1440);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<main id="ris" tabindex="-1"></main>');
    ris.append(document.getElementById("c").parentElement, document.getElementById("r1"));
    document.getElementById("chiudi").addEventListener("click", () => ris.focus());
  });
  await tocca(page, "#c");
  await tocca(page, "#chiudi");
  await page.waitForTimeout(50);
  assert.deepEqual([await aperto(page, "r1"), await fuoco(page)], [false, "ris"]);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("se il clic non dà il fuoco (Safari), dentro una finestra aperta col dito il fuoco torna al comando del riquadro e non resta alla finestra", async () => {
  const { page, contesto, errori } = await vai(360);
  await tocca(page, "#cf");
  await page.evaluate(() => addEventListener("mousedown", (e) => { if (e.target.closest("button")) { e.preventDefault(); document.getElementById("f1").focus(); } }, true));
  for (const [nome, chiudi] of [["Chiudi", () => tocca(page, "#ok3")], ["Esc", () => esc(page)]]) {
    await tocca(page, "#c3");
    assert.deepEqual([await aperto(page, "r3"), await fuoco(page)], [true, "f1"], "l'imitazione non regge");
    await chiudi();
    await page.waitForTimeout(50);
    assert.deepEqual([await aperto(page, "r3"), await fuoco(page)], [false, "c3"], nome);
  }
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("se il clic non dà il fuoco (Safari), in un contenitore che prende il fuoco il fuoco torna al comando e non resta lì", async () => {
  const { page, contesto, errori } = await vai(360);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<main id="ris" tabindex="-1"></main>');
    ris.append(document.getElementById("c").parentElement, document.getElementById("r1"));
  });
  await page.evaluate(() => addEventListener("mousedown", (e) => { if (e.target.closest("button")) { e.preventDefault(); document.getElementById("ris").focus(); } }, true));
  for (const [nome, chiudi] of [["Chiudi", () => tocca(page, "#chiudi")], ["Esc", () => esc(page)]]) {
    await tocca(page, "#c");
    assert.deepEqual([await aperto(page, "r1"), await fuoco(page)], [true, "ris"], "l'imitazione non regge");
    await chiudi();
    await page.waitForTimeout(50);
    assert.deepEqual([await aperto(page, "r1"), await fuoco(page)], [false, "c"], nome);
  }
  assert.deepEqual(errori, []);
  await contesto.close();
});

for (const w of [360, 1440]) test(`${w} px: un menu scritto fuori, aperto da una finestra nel riquadro, non la lascia invisibile a bloccare la pagina, anche senza «toggle»`, async () => {
  const { page, contesto, errori } = await vai(w);
  await page.evaluate(() => {
    addEventListener("toggle", (e) => { if (e.newState === "closed") e.stopImmediatePropagation(); }, true);
    document.getElementById("r2").insertAdjacentHTML("beforeend", '<button type="button" class="btn" data-foglio="fa" id="ca">Apri</button><dialog class="foglio" id="fa" aria-label="A"><div class="sh-body"><button type="button" class="btn" popovertarget="mf" aria-haspopup="menu" id="cm">Altro</button></div></dialog>');
    document.body.insertAdjacentHTML("beforeend", '<dialog class="menu" id="mf" popover aria-label="Altro"><button type="button" class="menu-v">Uno</button></dialog>');
  });
  await tocca(page, "#c2");
  await tocca(page, "#ca");
  await page.waitForTimeout(400);
  await tocca(page, "#cm");
  await page.waitForTimeout(400);
  await esc(page);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.querySelectorAll("dialog:modal").length), 0);
  assert.deepEqual(errori, []);
  await contesto.close();
});

// il fuoco dopo una finestra lo ridà il blocco della finestra, risalendo a chi ha aperto menu e riquadro
test("finestra aperta da un menu nel riquadro, o da un riquadro dentro una finestra: il fuoco torna al comando del riquadro", async () => {
  const { page, contesto, errori } = await vai(1440);
  await page.evaluate(() => {
    const finestra = (id) => `<dialog class="foglio" id="${id}" aria-label="${id}"><h2 class="sh-t">${id}</h2><div class="sh-foot"><button type="button" class="btn" data-chiudi>Annulla</button></div></dialog>`;
    m1.insertAdjacentHTML("beforeend", '<button type="button" class="menu-v" data-foglio="fm">Nuovo anno</button>');
    r3.insertAdjacentHTML("beforeend", '<button type="button" class="btn" data-foglio="fn" id="apri3">Altra</button>');
    document.body.insertAdjacentHTML("beforeend", finestra("fm") + finestra("fn"));
  });
  for (const [passi, id, torna] of [[["#c2", "#tend", "#m1 [data-foglio]"], "fm", "c2"], [["#cf", "#c3", "#apri3"], "fn", "c3"]]) {
    for (const s of passi) await tocca(page, s);
    assert.equal(await page.evaluate((id) => document.getElementById(id).open, id), true);
    await tocca(page, `#${id} [data-chiudi]`);
    await page.waitForTimeout(100);
    assert.equal(await fuoco(page), torna);
  }
  // subito dopo l'apertura, prima che arrivi «toggle»: chi l'ha aperto si sa già
  await page.evaluate(() => { r3.closest("dialog").close(); document.body.insertAdjacentHTML("beforeend", '<button type="button" id="cs" popovertarget="rs">Subito</button><div class="riquadro" id="rs" popover><button type="button" data-foglio="fn" id="subito">Finestra</button></div>'); });
  await page.evaluate(() => { cs.click(); subito.focus(); subito.click(); });
  await page.waitForFunction(() => fn.open);
  await tocca(page, "#fn [data-chiudi]");
  await page.waitForTimeout(100);
  assert.equal(await fuoco(page), "cs", "subito");
  // due riquadri che risultano aperti uno dall'altro: risalendo non si gira in tondo
  await esc(page);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<button type="button" popovertarget="ga" id="cg">Giro</button><div class="riquadro" id="ga" popover><button type="button" popovertarget="gb" id="ab">B</button><button type="button" data-foglio="fn" id="af">Finestra</button></div><div class="riquadro" id="gb" popover><button type="button" popovertarget="ga" id="ba">A</button></div>');
  });
  await tocca(page, "#cg");
  await page.evaluate(() => { ga.pindotDa = ba; gb.pindotDa = ab; }); // come se ognuno fosse stato aperto da dentro l'altro
  await tocca(page, "#af");
  assert.equal(await page.evaluate(() => fn.open), true);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("un # scritto male in un elenco degli errori non dà errori", async () => {
  const { page, contesto, errori } = await vai(1440);
  await page.evaluate(() => document.body.insertAdjacentHTML("afterbegin", '<div class="err blocco"><a href="#100%" id="rotto">Sconto</a></div>'));
  await page.click("#rotto");
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("360 px: nei riquadri aperti del campionario i bersagli sono da 44 px", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(CAMPIONE), misure(360));
  const ids = await page.$$eval(".riquadro[popover]", (m) => m.map((e) => e.id));
  assert.ok(ids.length > 5);
  for (const id of ids) {
    if (id === "r-note") await tocca(page, '[data-foglio="f-riq"]');
    await tocca(page, `[popovertarget="${id}"]:not([popovertargetaction])`);
    assert.equal(await aperto(page, id), true, id);
    assert.deepEqual((await page.evaluate(esamina, true)).piccoli, [], id);
    await esc(page);
    if (id === "r-note") await esc(page); // e poi la finestra
  }
  await contesto.close();
});

test("senza Popover (iOS 16): il clic su un errore verso un campo nel riquadro non dà errori", async () => {
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), {
    ...misure(390),
    prima: (ctx) => ctx.addInitScript(() => {
      for (const n of ["showPopover", "hidePopover", "togglePopover", "popover"]) delete HTMLElement.prototype[n];
      for (const C of [Element, Document]) for (const n of ["matches", "closest", "querySelector", "querySelectorAll"]) {
        const nat = C.prototype[n];
        if (nat) C.prototype[n] = function (s) {
          if (String(s).includes(":popover-open")) throw new DOMException(`'${s}' is not a valid selector.`, "SyntaxError");
          return nat.call(this, s);
        };
      }
    }),
  });
  await page.evaluate(() => {
    document.body.innerHTML = '<form data-errori><div class="err blocco"><a id="go" href="#in-riq">Manca</a></div>' +
      '<button type="button" popovertarget="rx">Apri</button>' +
      '<div class="riquadro" id="rx" popover><input id="in-riq" required></div></form>';
  });
  await page.locator("#go").click();
  await page.waitForTimeout(50);
  assert.deepEqual(errori, []);
  await contesto.close();
});

test("doppio tocco su Chiudi del riquadro non attiva ciò che sta sotto", async () => {
  const { page, contesto, errori } = await vai(390);
  await page.evaluate(() => {
    document.body.innerHTML = '<button type="button" class="btn" id="apri" popovertarget="rq" style="position:fixed;top:10px;left:10px">Apri</button>' +
      '<button type="button" class="btn" id="sotto" style="position:fixed;top:80px;left:10px;width:200px;height:120px">Sotto</button>' +
      '<div class="riquadro" id="rq" popover><button type="button" class="btn" id="chiudi-rq" popovertarget="rq" popovertargetaction="hide">Chiudi</button></div>';
    window.sottoClic = 0;
    document.getElementById("sotto").addEventListener("click", () => window.sottoClic++);
  });
  await page.locator("#apri").tap();
  await fermo(page);
  const box = await page.locator("#chiudi-rq").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(100);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.sottoClic), 0);
  assert.deepEqual(errori, []);
  await contesto.close();
});
