// Il pulsante: misure, stati, attesa, conferma a due tocchi, nome del comando solo icona.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri, senzaConteggio } = require("./aiuto");

const PAGINA = "campionario/pezzi/pulsante.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const ic = (nome, taglia = "media") => `<svg class="ic ic-${taglia}" aria-hidden="true"><use href="../../pindot/icone.svg#${nome}"/></svg>`;
const BANCO = `
  <p><button type="button" class="btn" id="semplice">Annulla</button></p>
  <p><button type="button" class="btn" id="nome">${ic("pencil")}Modifica</button></p>
  <p><button type="button" class="btn ib" id="matita" aria-label="Modifica la quota">${ic("pencil")}</button></p>
  <p><button type="button" class="btn pericolo" id="elimina" data-conferma="Sì, elimina">${ic("trash")} Elimina l’attività</button></p>
  <p><button type="button" class="btn pericolo ib" id="cestino" aria-label="Elimina la quota" data-conferma="Sì, elimina la quota">${ic("trash")}</button></p>
  <form id="modulo"><input id="campo" aria-label="Nome"><button type="submit" class="btn pri" id="invia" data-conferma="Sì, invia">Invia</button></form>
  <p><a class="btn" id="via" href="#eseguito" data-conferma="Sì, apri">Apri</a></p>`;

// il banco di prova al posto degli esempi; in window.fatti ciò che l'app riceve davvero
async function banco(opzioni = misure(1440), html = BANCO, hash = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + hash), opzioni);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.fatti = [];
    document.addEventListener("click", (e) => { const b = e.target.closest(".btn"); if (b) window.fatti.push(b.id); });
    document.addEventListener("submit", (e) => { e.preventDefault(); window.fatti.push(`invio:${e.submitter?.id}`); });
  }, html);
  return r;
}
const fatti = (page) => page.evaluate(() => window.fatti);
const armato = (page, sel) => page.locator(sel).evaluate((e) => e.classList.contains("conferma"));
const stile = (page, sel, nomi, pseudo) => page.locator(sel).evaluate((e, [nomi, pseudo]) => { const s = getComputedStyle(e, pseudo); return nomi.map((n) => s[n]); }, [nomi, pseudo ?? null]);
const scatola = (page, sel) => page.locator(sel).evaluate((e) => [e.offsetWidth, e.offsetHeight]);
const etichette = (page) => page.locator(".etichetta").allTextContents();
const tieni = async (contesto, page, sel, ms, sposta = 0) => {
  const r = await page.locator(sel).boundingBox();
  const cdp = await contesto.newCDPSession(page);
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  if (sposta) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + sposta, y }] });
  await page.waitForTimeout(ms);
  return () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};

test("alto 36 col mouse e 44 col dito; solo icona quadrato; testo in peso 500", async () => {
  for (const [larghezza, alto] of [[1440, 36], [390, 44]]) {
    for (const hash of ["", "#grande"]) {
      const { page, contesto } = await banco(misure(larghezza), BANCO, hash);
      for (const sel of ["#semplice", "#nome", "#elimina", "#via"]) assert.equal((await scatola(page, sel))[1], alto, `${sel}${hash}`);
      assert.deepEqual(await scatola(page, "#matita"), [alto, alto]);
      assert.deepEqual(await stile(page, "#semplice", ["fontWeight", "borderTopLeftRadius"]), ["500", `${alto / 2}px`]);
      await contesto.close();
    }
  }
});

test("premuto si stringe a .97; con «movimento ridotto» no", async () => {
  for (const [ridotto, atteso] of [["no-preference", "matrix(0.97, 0, 0, 0.97, 0, 0)"], ["reduce", "none"]]) {
    const { page, contesto } = await banco(misure(1440, { reducedMotion: ridotto }));
    for (const sel of ["#semplice", "#via"]) {
      await page.locator(sel).hover();
      await page.mouse.down();
      await page.waitForTimeout(250);
      assert.deepEqual(await stile(page, sel, ["transform"]), [atteso], `${sel} ${ridotto}`);
      await page.mouse.up();
    }
    // anche il secondo tocco della conferma dà il segno della pressione
    await page.locator("#elimina").click();
    await page.locator("#elimina").hover();
    await page.mouse.down();
    await page.waitForTimeout(250);
    assert.deepEqual(await stile(page, "#elimina", ["transform"]), [atteso], `armato ${ridotto}`);
    await page.mouse.up();
    await contesto.close();
  }
});

test("spento: opaco al 40%, non si preme, il collegamento non si apre e il modulo non parte", async () => {
  const { page, contesto } = await banco(misure(1440), `
    <form><button class="btn pri" id="a" disabled>Salva</button><button class="btn pri" id="b" aria-disabled="true">Salva</button></form>
    <a class="btn pericolo" id="c" href="#aperto" aria-disabled="true">Vai</a>`);
  for (const sel of ["#a", "#b", "#c"]) {
    assert.deepEqual(await stile(page, sel, ["opacity", "cursor"]), ["0.4", "default"], sel);
    await page.locator(sel).click({ force: true });
    await page.locator(sel).hover({ force: true });
    await page.mouse.down();
    await page.waitForTimeout(200);
    assert.deepEqual(await stile(page, sel, ["transform"]), ["none"], `${sel} si stringe`);
    await page.mouse.up();
  }
  await page.locator("#b").press("Enter");
  await page.locator("#c").press("Enter");
  assert.deepEqual(await fatti(page), []);
  assert.equal(new URL(page.url()).hash, "");
  await contesto.close();
});

test("in attesa: con Tab ci si arriva ancora", async () => {
  const { page, contesto } = await banco(misure(1440), `<button type="button" class="btn" id="prima">Prima</button><button type="button" class="btn" id="a" aria-busy="true">${ic("check")}Salvataggio</button>`);
  await page.locator("#prima").focus();
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "a");
  assert.equal(await page.locator("#a").evaluate((e) => e.disabled), false);
  await contesto.close();
});

test("in attesa: né clic, né Invio, né Spazio lo fanno ripartire; finita l'attesa torna a funzionare", async () => {
  const { page, contesto } = await banco(misure(1440), `
    <form><input id="campo" aria-label="Nome"><button class="btn pri" id="invia" aria-busy="true">Salva</button></form>
    <a class="btn" id="vai" href="#aperto" aria-busy="true">Vai</a>`);
  await page.locator("#invia").click();
  await page.locator("#invia").press("Enter");
  await page.locator("#invia").press(" ");
  await page.locator("#campo").press("Enter"); // l'invio del modulo da un campo passa dal pulsante
  await page.locator("#vai").click();
  await page.locator("#vai").press("Enter");
  assert.deepEqual(await fatti(page), []);
  assert.equal(new URL(page.url()).hash, "");
  await page.locator("#invia").evaluate((e) => e.removeAttribute("aria-busy"));
  await page.locator("#invia").click();
  assert.deepEqual(await fatti(page), ["invia", "invio:invia"]);
  await contesto.close();
});

test("in attesa: con un'icona la larghezza non cambia, né subito né quando compare l'anello", async () => {
  const html = `<p><button class="btn" id="a">${ic("check")}Salva</button></p><p><button class="btn ib" id="b" aria-label="Salva">${ic("check")}</button></p>
    <p><button class="btn" id="c">${ic("check", "piccola")}Salva</button></p><p><button class="btn" id="d">${ic("check", "grande")}Salva</button></p>
    <p><button class="btn" id="e">Avanti ${ic("chevron-right")}</button></p>`;
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await banco(misure(larghezza), html);
    const sel = ["#a", "#b", "#c", "#d", "#e"];
    const tutte = () => Promise.all(sel.map((s) => scatola(page, s)));
    const prima = await tutte();
    await page.evaluate(() => document.querySelectorAll(".btn").forEach((b) => b.setAttribute("aria-busy", "true")));
    assert.deepEqual(await tutte(), prima, "subito");
    await page.waitForTimeout(1500);
    assert.deepEqual(await tutte(), prima, "con l'anello");
    for (const [s, lato] of [["#a", "20px"], ["#b", "20px"], ["#c", "16px"], ["#d", "24px"], ["#e", "20px"]]) {
      assert.deepEqual(await stile(page, s, ["width", "opacity"], "::before"), [lato, "1"], `${s}: anello`);
      assert.deepEqual(await stile(page, `${s} svg`, ["width", "opacity"]), ["0px", "0"], `${s}: icona`);
    }
    await contesto.close();
  }
});

test("in attesa: l'anello compare solo dopo circa un secondo, in dissolvenza; prima non si vede niente", async () => {
  for (const ridotto of ["no-preference", "reduce"]) {
    const { page, contesto } = await banco(misure(1440, { reducedMotion: ridotto }), `<p><button class="btn" id="a">${ic("check")}Salva</button></p><p><button class="btn" id="b">Invio in corso</button></p>`);
    const prima = await scatola(page, "#b");
    await page.evaluate(() => document.querySelectorAll(".btn").forEach((b) => b.setAttribute("aria-busy", "true")));
    await page.waitForTimeout(600);
    for (const s of ["#a", "#b"]) assert.deepEqual(await stile(page, s, ["width", "opacity"], "::before"), ["0px", "0"], `${s}: anello troppo presto`);
    assert.deepEqual(await stile(page, "#a svg", ["width", "opacity"]), ["20px", "1"], "l'icona resta");
    assert.deepEqual(await scatola(page, "#b"), prima, "la parola resta dov'era");
    await page.locator("#b").click(); // ma è già bloccato
    assert.deepEqual(await fatti(page), []);
    await page.waitForTimeout(900);
    for (const s of ["#a", "#b"]) assert.deepEqual(await stile(page, s, ["width", "opacity"], "::before"), ["20px", "1"], `${s}: anello`);
    assert.ok((await scatola(page, "#b"))[0] > prima[0], "senza icona l'anello sta prima della parola");
    const [nomi, durate] = await stile(page, "#a", ["animationName", "animationDuration"], "::before");
    assert.deepEqual([nomi.includes("appare"), nomi.includes("gira")], [true, ridotto !== "reduce"], nomi);
    assert.ok(parseFloat(durate.split(", ")[1]) > 0.1, "compare senza dissolvenza");
    await page.locator("#a").evaluate((e) => e.removeAttribute("aria-busy"));
    assert.deepEqual(await stile(page, "#a svg", ["width", "opacity"]), ["20px", "1"]);
    await contesto.close();
  }
});

test("testo lunghissimo a 360: va a capo dentro il pulsante, niente esce", async () => {
  for (const hash of ["", "#grande"]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + hash), misure(360));
    const r = await page.evaluate(() => [...document.querySelectorAll(".cam-stretto .btn")].map((b) => {
      const q = b.getBoundingClientRect(), fuori = b.parentElement.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(b);
      const dentro = [...range.getClientRects()].every((t) => t.left >= q.left - 0.5 && t.right <= q.right + 0.5 && t.top >= q.top - 0.5 && t.bottom <= q.bottom + 0.5);
      return { dentro: dentro && q.left >= fuori.left - 0.5 && q.right <= fuori.right + 0.5, alto: q.height, angolo: parseFloat(getComputedStyle(b).borderTopLeftRadius) };
    }));
    assert.equal(r.length, 3);
    assert.deepEqual(r.filter((x) => !x.dentro), [], hash);
    assert.ok(r[0].alto > 60 && r[1].alto > 44, `non cresce: ${r.map((x) => x.alto)}`);
    assert.ok(r[0].angolo === 22, "l'angolo resta quello di una riga sola");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
    await contesto.close();
  }
});

test("in una riga accanto a un testo lungo, un comando corto non si spezza", async () => {
  const { page, contesto } = await banco(misure(360), `<div style="display:flex;gap:8px"><p style="flex:1;min-width:0">Quota annuale dell’associazione di volontariato</p><button class="btn" id="a">Annulla</button></div>`);
  assert.equal((await scatola(page, "#a"))[1], 44);
  await contesto.close();
});

test("conferma: il primo tocco arma, l'icona resta, il nome diventa la conferma; il secondo esegue", async () => {
  const { page, contesto } = await banco();
  await page.evaluate(() => { const b = document.querySelector("#elimina"); window.nodi = [...b.childNodes]; window.html = b.innerHTML; });
  const largo = (await scatola(page, "#elimina"))[0];
  await page.locator("#elimina").click();
  assert.deepEqual(await fatti(page), [], "il primo tocco non esegue");
  assert.equal(await armato(page, "#elimina"), true);
  assert.equal((await page.locator("#elimina").textContent()).trim(), "Sì, elimina");
  assert.equal(await page.evaluate(() => document.querySelector("#elimina svg") === window.nodi[0]), true, "l'icona è sparita");
  assert.equal(await page.getByRole("button", { name: "Sì, elimina", exact: true }).count(), 1);
  assert.ok((await scatola(page, "#elimina"))[0] >= largo, "si restringe sotto il puntatore");
  await page.locator('[aria-live="polite"]', { hasText: "Sì, elimina" }).waitFor({ state: "attached" });
  assert.equal(await page.locator("[aria-live]").count(), 1);
  await page.locator("#semplice").hover(); // il rosso pieno è della conferma, non del mouse sopra
  await page.locator("#elimina").hover();
  await page.waitForTimeout(250);
  assert.deepEqual(await stile(page, "#elimina", ["backgroundColor", "color"]), ["rgb(179, 38, 30)", "rgb(255, 255, 255)"]);
  assert.equal(await page.locator("#elimina").evaluate((e) => e.matches(":focus-visible")), false, "anello dopo il clic");
  await page.waitForTimeout(500);
  await page.locator("#elimina").click();
  assert.deepEqual(await fatti(page), ["elimina"]);
  assert.equal(await page.evaluate(() => {
    const b = document.querySelector("#elimina");
    return b.innerHTML === window.html && b.childNodes.length === window.nodi.length && window.nodi.every((n, i) => b.childNodes[i] === n)
      && !b.hasAttribute("aria-label") && !b.style.minWidth && !b.classList.contains("conferma");
  }), true, "non torna identico");
  assert.equal(await page.locator("[aria-live]").textContent(), "");
  await contesto.close();
});

test("conferma: il mouse sopra un comando giallo armato non lo rende illeggibile", async () => {
  const { page, contesto } = await banco();
  await page.locator("#invia").click();
  await page.waitForTimeout(250);
  assert.deepEqual(await stile(page, "#invia", ["backgroundColor", "color"]), ["rgb(28, 27, 25)", "rgb(255, 255, 255)"]);
  await contesto.close();
});

test("conferma: un doppio clic non vale, né col mouse né col dito", async () => {
  for (const safari of [false, true]) {
    const { page, contesto } = await banco(); // col mouse il conto c'è sempre
    await page.locator("#elimina").dblclick();
    assert.deepEqual(await fatti(page), [], `mouse ${safari}`);
    assert.equal(await armato(page, "#elimina"), true);
    await contesto.close();
    const dito = await banco(misure(390));
    if (safari) await senzaConteggio(dito.page);
    const r = await dito.page.locator("#elimina").boundingBox();
    const cdp = await dito.contesto.newCDPSession(dito.page);
    let lato = 0; // il dito non ricade mai nello stesso punto: 25 px fra un tocco e l'altro
    const tocca = async (attesa) => {
      lato = 1 - lato;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: r.x + 20 + 20 * lato, y: r.y + 10 + 15 * lato }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await dito.page.waitForTimeout(attesa);
    };
    // tre tocchi restano un gesto solo, anche se dal primo al terzo passa più di mezzo secondo
    for (const attesa of [120, 350, 350]) await tocca(attesa);
    assert.deepEqual(await fatti(dito.page), [], `due tocchi veloci col dito hanno eseguito ${safari}`);
    await dito.page.waitForTimeout(210);
    await tocca(0);
    assert.deepEqual(await fatti(dito.page), ["elimina"], `${safari}`);
    await dito.contesto.close();
  }
});

test("conferma: dopo --durata-avviso (5 secondi) torna com'era", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.clock.install();
  await page.reload();
  const sel = 'button[data-conferma="Sì, elimina"]';
  await page.locator(sel).click();
  await page.clock.runFor(4500);
  assert.equal(await armato(page, sel), true);
  await page.clock.runFor(600);
  assert.equal(await armato(page, sel), false);
  assert.equal((await page.locator(sel).textContent()).trim(), "Elimina l’attività");
  // il tempo si legge dal CSS
  await page.evaluate(() => document.documentElement.style.setProperty("--durata-avviso", "1s"));
  await page.locator(sel).click();
  await page.clock.runFor(1100);
  assert.equal(await armato(page, sel), false);
  await contesto.close();
});

test("conferma: Esc, Tab e un clic altrove disarmano", async () => {
  const { page, contesto } = await banco();
  for (const [come, gesto] of [
    ["Esc", () => page.keyboard.press("Escape")],
    ["Tab", () => page.keyboard.press("Tab")],
    ["clic altrove", () => page.mouse.click(5, 5)],
    ["un'altra conferma", () => page.locator("#cestino").click()],
  ]) {
    await page.locator("#elimina").click();
    assert.equal(await armato(page, "#elimina"), true, come);
    await gesto();
    assert.equal(await armato(page, "#elimina"), false, come);
    assert.equal((await page.locator("#elimina").textContent()).trim(), "Elimina l’attività", come);
  }
  assert.deepEqual(await fatti(page), []);
  await contesto.close();
});

// un elemento che non prende il fuoco non deve disarmarsi proprio al secondo tocco
const SENZA_FUOCO = `<p><a class="btn" id="ancora" data-conferma="Sì, elimina">Elimina</a></p>
  <p><label class="btn" id="voce" data-conferma="Sì, elimina">Elimina</label></p>
  <p><div role="button" class="btn" id="finto" data-conferma="Sì, elimina">Elimina</div></p><p>Altrove</p>`;
for (const w of [390, 1440]) {
  test(`${w} px, conferma su un elemento senza fuoco: al secondo tocco esegue; lasciato lì, scade`, async () => {
    const { page, contesto } = await banco(misure(w), SENZA_FUOCO);
    const colpo = (sel) => (w < 760 ? page.locator(sel).tap() : page.locator(sel).click());
    for (const id of ["ancora", "voce", "finto"]) {
      await colpo(`#${id}`);
      await page.waitForTimeout(550); // non deve sembrare un doppio tocco
      assert.equal(await armato(page, `#${id}`), true, id);
      await colpo(`#${id}`);
      assert.equal(await armato(page, `#${id}`), false, id);
    }
    assert.deepEqual(await fatti(page), ["ancora", "voce", "finto"]);
    await page.evaluate(() => document.documentElement.style.setProperty("--durata-avviso", "300ms"));
    await colpo("#finto");
    await colpo("p:last-child");
    await page.waitForTimeout(500);
    assert.equal(await armato(page, "#finto"), false);
    await contesto.close();
  });
}

test("conferma nel modulo: parte solo al secondo tocco, col suo pulsante", async () => {
  const { page, contesto } = await banco();
  await page.locator("#invia").click();
  assert.deepEqual(await fatti(page), []);
  await page.waitForTimeout(500);
  await page.locator("#invia").click();
  assert.deepEqual(await fatti(page), ["invia", "invio:invia"]);
  await contesto.close();
});

test("conferma da tastiera: Invio due volte e Spazio due volte; tenere giù Invio non conferma", async () => {
  const { page, contesto } = await banco();
  for (const tasto of ["Enter", " "]) {
    await page.evaluate(() => { window.fatti = []; });
    await page.locator("#invia").focus();
    await page.keyboard.press(tasto);
    assert.deepEqual(await fatti(page), [], tasto);
    await page.keyboard.press(tasto);
    assert.deepEqual(await fatti(page), ["invia", "invio:invia"], tasto);
  }
  await page.evaluate(() => { window.fatti = []; });
  await page.locator("#elimina").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter"); // la ripetizione del tasto tenuto giù
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  assert.deepEqual(await fatti(page), []);
  assert.equal(await armato(page, "#elimina"), true);
  await contesto.close();
});

test("conferma su un collegamento: si apre solo al secondo tocco", async () => {
  const { page, contesto } = await banco(misure(390));
  await page.locator("#via").tap();
  assert.equal(new URL(page.url()).hash, "");
  await page.waitForTimeout(600);
  await page.locator("#via").tap();
  assert.equal(new URL(page.url()).hash, "#eseguito");
  await contesto.close();
});

test("conferma solo icona: rosso, la domanda vicino al pulsante per tutti i 5 secondi, poi il nome di prima", async () => {
  const { page, contesto } = await banco(misure(360));
  await page.clock.install();
  await page.evaluate(() => window.nodi = [...document.querySelector("#cestino").childNodes]);
  await page.locator("#cestino").tap();
  assert.deepEqual(await etichette(page), ["Sì, elimina la quota"]);
  assert.equal(await page.getByRole("button", { name: "Sì, elimina la quota", exact: true }).count(), 1);
  assert.equal(await page.locator("#cestino").getAttribute("title"), null);
  await page.clock.runFor(4300); // l'orologio finto va avanti anche col tempo vero: si lascia margine
  await page.waitForTimeout(250); // le transizioni del CSS non seguono l'orologio finto
  assert.equal(await page.locator(".etichetta").count(), 1);
  const [e, b] = await Promise.all([page.locator(".etichetta").boundingBox(), page.locator("#cestino").boundingBox()]);
  assert.ok(e.x >= 8 && e.x + e.width <= 352, "esce dallo schermo");
  assert.ok(Math.min(Math.abs(e.y + e.height - b.y), Math.abs(e.y - b.y - b.height)) <= 8.5, "lontana dal pulsante");
  assert.deepEqual(await stile(page, "#cestino", ["backgroundColor"]), ["rgb(179, 38, 30)"]);
  await page.clock.runFor(600);
  assert.equal(await page.locator(".etichetta").count(), 0);
  assert.equal(await page.locator("#cestino").getAttribute("aria-label"), "Elimina la quota");
  assert.equal(await page.evaluate(() => window.nodi.every((n, i) => document.querySelector("#cestino").childNodes[i] === n)), true);
  assert.deepEqual(await fatti(page), []);
  await contesto.close();
});

test("in una finestra aperta: la domanda sta sopra, si sente, e il primo Esc non chiude la finestra", async () => {
  const { page, contesto } = await banco(misure(1440), `<dialog id="finestra"><button class="btn ib" id="a" aria-label="Elimina" data-conferma="Sì, elimina">${ic("trash")}</button></dialog>`);
  await page.evaluate(() => document.querySelector("#finestra").showModal());
  await page.locator("#a").click();
  assert.equal(await page.locator(".etichetta").evaluate((e) => e.matches(":popover-open")), true);
  await page.locator('#finestra [aria-live="polite"]', { hasText: "Sì, elimina" }).waitFor({ state: "attached" });
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#finestra").open, document.querySelector("#a").classList.contains("conferma")]), [true, false]);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.querySelector("#finestra").open), false);
  await contesto.close();
});

test("solo icona: title uguale al nome, anche per chi nasce dopo", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  assert.equal(await page.locator('button[aria-label="Modifica"]').getAttribute("title"), "Modifica");
  await page.evaluate((html) => document.querySelector("main").insertAdjacentHTML("afterbegin", html), `<button class="btn ib" id="nuovo" aria-label="Aggiungi">${ic("plus")}</button>`);
  await page.locator("#nuovo").hover();
  assert.equal(await page.locator("#nuovo").getAttribute("title"), "Aggiungi");
  assert.equal(await page.locator(".etichetta").count(), 0, "col mouse basta il title");
  await contesto.close();
});

test("solo icona, col dito: la pressione lunga mostra il nome e il comando non scatta; il tocco breve sì", async () => {
  const { page, contesto } = await banco(misure(390), BANCO + `<a class="btn ib" id="casa" href="#casa" aria-label="Vai all’inizio">${ic("home")}</a>`);
  for (const [sel, nome] of [["#matita", "Modifica la quota"], ["#casa", "Vai all’inizio"], ["#cestino", "Elimina la quota"]]) {
    const lascia = await tieni(contesto, page, sel, 300);
    assert.equal(await page.locator(".etichetta").count(), 0, "troppo presto");
    await page.waitForTimeout(350);
    assert.deepEqual(await etichette(page), [nome]);
    await lascia();
    await page.waitForTimeout(600);
    assert.deepEqual(await fatti(page), [], `${sel}: è scattato`);
    await page.waitForTimeout(1100);
    assert.equal(await page.locator(".etichetta").count(), 0, "il nome resta");
  }
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(await armato(page, "#cestino"), false);
  await page.locator("#matita").tap();
  assert.deepEqual(await fatti(page), ["matita"]);
  assert.equal(await page.locator(".etichetta").count(), 0, "un tocco non mostra il nome");
  // chi sposta il dito sta scorrendo
  const lascia = await tieni(contesto, page, "#matita", 600, 30);
  assert.equal(await page.locator(".etichetta").count(), 0);
  await lascia();
  await contesto.close();
});

test("solo icona, da tastiera: il nome compare col fuoco, se ne va con Esc, col fuoco e alla pressione", async () => {
  const { page, contesto } = await banco();
  const arriva = async () => {
    await page.locator("#nome").focus();
    await page.keyboard.press("Tab");
    assert.deepEqual(await etichette(page), ["Modifica la quota"]);
  };
  await arriva();
  await page.waitForTimeout(1700);
  assert.equal(await page.locator(".etichetta").count(), 1, "resta finché c'è il fuoco");
  await page.keyboard.press("Escape");
  assert.deepEqual(await etichette(page), []);
  assert.equal(await page.evaluate(() => document.activeElement.id), "matita");
  await arriva();
  await page.keyboard.press("Shift+Tab");
  assert.deepEqual(await etichette(page), [], "il fuoco se n'è andato");
  await arriva();
  await page.keyboard.press("Enter");
  assert.deepEqual(await etichette(page), [], "alla pressione");
  await arriva();
  await page.locator("#matita").click();
  assert.deepEqual(await etichette(page), []);
  await contesto.close();
});

test("solo icona: il fuoco dato dal mouse o dal dito non mostra il nome", async () => {
  for (const opzioni of [misure(1440), misure(390)]) {
    const { page, contesto } = await banco(opzioni);
    await page.locator("#matita")[opzioni.hasTouch ? "tap" : "click"]();
    assert.equal(await page.evaluate(() => document.activeElement.id), "matita");
    assert.equal(await page.locator(".etichetta").count(), 0);
    await contesto.close();
  }
});

test("la scritta che elimina si legge, a riposo e sul fondo di passaggio", async () => {
  const { page, contesto } = await banco();
  const leggi = () => stile(page, "#elimina", ["color", "backgroundColor"]);
  const contrasto = (coppia) => {
    const luce = (s) => {
      const n = s.match(/-?[\d.]+/g).slice(0, 3).map((v) => (s.startsWith("color(") ? Number(v) : v / 255));
      return n.reduce((t, v, i) => t + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0);
    };
    const [a, b] = coppia.map(luce);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const riposo = await leggi();
  await page.locator("#elimina").hover();
  await page.waitForTimeout(250);
  const sopra = await leggi();
  assert.notEqual(sopra[1], riposo[1], "il passaggio del mouse non si vede");
  assert.equal(sopra[0], "rgb(179, 38, 30)", "al passaggio resta rossa la scritta, non il fondo");
  for (const c of [riposo, sopra]) assert.ok(contrasto(c) >= 4.5, `${c}: ${contrasto(c).toFixed(2)}`);
  await contesto.close();
});

test("vale anche per ciò che nasce dopo", async () => {
  const { page, contesto } = await banco(misure(1440), "");
  await page.evaluate((html) => document.querySelector("main").insertAdjacentHTML("beforeend", html),
    `<button type="button" class="btn" id="n" data-conferma="Sì, azzera">Azzera</button><button type="button" class="btn" id="m" aria-busy="true">Invio</button>`);
  await page.locator("#m").click();
  await page.locator("#n").click();
  assert.deepEqual(await fatti(page), []);
  assert.equal(await page.locator("#n").textContent(), "Sì, azzera");
  await page.waitForTimeout(500);
  await page.locator("#n").click();
  assert.deepEqual(await fatti(page), ["n"]);
  await contesto.close();
});

// rettangolo sullo schermo; un tocco vero nello stesso punto, senza che la prova insegua il pulsante
const posto = (page, sel) => page.locator(sel).boundingBox();
const contiene = (nuovo, vecchio) => nuovo.x <= vecchio.x + 1 && nuovo.y <= vecchio.y + 1 &&
  nuovo.x + nuovo.width >= vecchio.x + vecchio.width - 1 && nuovo.y + nuovo.height >= vecchio.y + vecchio.height - 1;
const spezzate = (page, sel) => page.locator(sel).evaluate((e) => {
  const giro = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), r = document.createRange(), male = [];
  while (giro.nextNode()) {
    for (const m of giro.currentNode.data.matchAll(/\S+/g)) {
      r.setStart(giro.currentNode, m.index);
      r.setEnd(giro.currentNode, m.index + m[0].length);
      if (r.getClientRects().length > 1) male.push(m[0]);
    }
  }
  return male;
});
const RIGA = (parole, conferma = "Sì, elimina") => `<div class="card"><div class="drow"><div class="drow-t">Verbale di dicembre</div><div class="drow-b"><button type="button" class="btn">Apri</button><button type="button" class="btn pericolo" id="riga" data-conferma="${conferma}">Elimina</button></div></div></div>
  <header class="bar"><div class="bar-nav"><div class="bar-l"><span class="bar-title">Verbali</span></div></div><div class="acts">
  <button type="button" class="btn">${parole[0]}</button><button type="button" class="btn pericolo" id="basso" data-conferma="${conferma}">Elimina</button><button type="button" class="btn">${parole[1]}</button></div></header>`;

test("conferma col dito in una riga e nei comandi in basso: due tocchi nello stesso punto eseguono", async () => {
  for (const larghezza of [360, 390, 412]) {
    for (const parole of [["Modifica", "Stampa"], ["Copia", "Salva e chiudi"]]) {
      const { page, contesto } = await banco(misure(larghezza), RIGA(parole));
      for (const sel of ["#riga", "#basso"]) {
        const caso = `${larghezza} ${parole[1]} ${sel}`;
        const prima = await posto(page, sel);
        const x = prima.x + prima.width / 2, y = prima.y + prima.height / 2;
        await page.evaluate(() => { window.fatti = []; });
        await page.touchscreen.tap(x, y);
        await page.waitForTimeout(550); // non deve sembrare un doppio tocco
        assert.equal(await armato(page, sel), true, caso);
        assert.ok(contiene(await posto(page, sel), prima), `${caso}: si è spostato da sotto il dito ${JSON.stringify([prima, await posto(page, sel)])}`);
        assert.deepEqual(await spezzate(page, sel), [], `${caso}: parola spezzata`);
        await page.touchscreen.tap(x, y);
        assert.deepEqual(await fatti(page), [sel.slice(1)], caso);
      }
      await contesto.close();
    }
  }
});

test("conferma: se una parola intera non ci sta, il pulsante resta com'è e la domanda sta accanto", async () => {
  const { page, contesto } = await banco(misure(360), RIGA(["Copia", "Salva e chiudi"], "Sì, disiscrivi definitivamente"));
  for (const sel of ["#riga"]) { // in basso lo stesso pulsante, allargato, contiene ancora quello di prima
    await page.evaluate((s) => { window.fatti = []; window.nodi = [...document.querySelector(s).childNodes]; }, sel);
    const prima = await posto(page, sel);
    const x = prima.x + prima.width / 2, y = prima.y + prima.height / 2;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(550);
    assert.deepEqual(await etichette(page), ["Sì, disiscrivi definitivamente"], sel);
    assert.equal(await page.locator(sel).evaluate((e) => e.textContent === "Elimina" && window.nodi.every((n, i) => e.childNodes[i] === n)), true, sel);
    assert.equal(await page.locator(sel).getAttribute("aria-label"), "Sì, disiscrivi definitivamente");
    assert.ok(contiene(await posto(page, sel), prima), sel);
    await page.touchscreen.tap(x, y);
    assert.deepEqual(await fatti(page), [sel.slice(1)]);
    assert.deepEqual(await etichette(page), []);
    assert.equal(await page.locator(sel).evaluate((e) => e.getAttribute("style") || ""), "", "stile rimasto");
  }
  await contesto.close();
});

test("comando a icona: se l'app cambia aria-label il nome mostrato la segue; il title dell'app resta", async () => {
  const { page, contesto } = await banco(misure(1440), BANCO + `<button type="button" class="btn ib" id="suo" aria-label="Apri menu" title="Menu (M)">${ic("plus")}</button>`);
  await page.locator("#matita").hover();
  assert.equal(await page.locator("#matita").getAttribute("title"), "Modifica la quota");
  await page.evaluate(() => { for (const s of ["#matita", "#suo"]) document.querySelector(s).setAttribute("aria-label", "Chiudi menu"); });
  assert.equal(await page.locator("#matita").getAttribute("title"), "Chiudi menu");
  assert.equal(await page.locator("#suo").getAttribute("title"), "Menu (M)");
  await page.locator("#nome").focus();
  await page.keyboard.press("Tab");
  assert.deepEqual(await etichette(page), ["Chiudi menu"]);
  await contesto.close();
});

test("dopo una pressione lunga finita in uno scorrimento, l'Invio successivo passa", async () => {
  const { page, contesto } = await banco(misure(390), `<form><input id="campo" aria-label="Nome"><button class="btn" id="invia">Invia</button></form>
    <p><button type="button" class="btn ib" id="matita" aria-label="Modifica la quota">${ic("pencil")}</button></p><div style="height:3000px"></div>`);
  await page.evaluate(() => { window.annullati = 0; document.addEventListener("pointercancel", () => window.annullati++, true); });
  await page.locator("#campo").focus();
  const r = await posto(page, "#matita");
  const cdp = await contesto.newCDPSession(page);
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.waitForTimeout(600);
  for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 30 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.equal(await page.evaluate(() => window.annullati), 1, "la prova non ha fatto scorrere");
  await page.locator("#campo").press("Enter");
  assert.ok((await fatti(page)).some((f) => f.startsWith("invio")), "l'invio è stato mangiato");
  await contesto.close();
});

test("conferma: se l'app riscrive il pulsante armato, al disarmo resta il testo nuovo", async () => {
  const { page, contesto } = await banco(misure(1440), `<button type="button" class="btn pericolo" id="a" data-conferma="Sì, elimina">Elimina 2</button>`);
  for (const scrive of ["e => { e.textContent = 'Elimina 3'; }", "e => { e.firstChild.data = 'Elimina 4'; }"]) {
    await page.locator("#a").click();
    await page.locator("#a").evaluate((e, f) => eval(f)(e), scrive);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#a").textContent(), scrive.match(/Elimina \d/)[0]);
    assert.equal(await page.locator("#a").getAttribute("aria-label"), null);
  }
  await contesto.close();
});

test("pressione lunga su un comando che sparisce: nessun nome nell'angolo", async () => {
  const { page, contesto } = await banco(misure(390));
  const lascia = await tieni(contesto, page, "#matita", 150);
  await page.locator("#matita").evaluate((e) => e.remove());
  await page.waitForTimeout(500);
  assert.deepEqual(await etichette(page), []);
  await lascia();
  await contesto.close();
});

// luce di un colore rgb()/color(srgb …), per i contrasti
const luce = (s) => (s.match(/-?[\d.]+/g).slice(0, 3).map((v) => (s.startsWith("color(") ? Number(v) : v / 255))
  .reduce((t, v, i) => t + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0));

test("spento con aria-disabled: col Tab l'anello si vede (3:1) e il collegamento si raggiunge", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.locator('button[aria-disabled="true"]').focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const r = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return { chi: document.activeElement.textContent.trim(), anello: s.outlineColor, opacita: Number(s.opacity) };
  });
  assert.equal(r.chi, "Scarica l’elenco");
  const n = r.anello.match(/-?[\d.]+/g).map(Number);
  const rgb = n.slice(0, 3).map((v) => (r.anello.startsWith("color(") ? v * 255 : v));
  const alfa = (n[3] ?? 1) * r.opacita;
  const sul_bianco = `rgb(${rgb.map((v) => v * alfa + 255 * (1 - alfa)).join(",")})`;
  const contrasto = 1.05 / (luce(sul_bianco) + 0.05);
  assert.ok(contrasto >= 3, `anello ${contrasto.toFixed(2)}:1`);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Vai ai pagamenti");
  await contesto.close();
});

test("in attesa: dopo --durata-attesa la regione dice «In corso», o le parole di data-attesa; un'attesa breve tace", async () => {
  const { page, contesto } = await banco(misure(1440), `<button class="btn" id="a">Salva</button><button class="btn" id="b" data-attesa="Invio in corso">Invia</button><dialog id="f"><button class="btn" id="c">Salva</button></dialog>`);
  await page.evaluate(() => document.documentElement.style.setProperty("--durata-attesa", "400ms"));
  const voce = () => page.locator("[aria-live]").textContent();
  const attesa = (s, si = true) => page.locator(s).evaluate((e, si) => (si ? e.setAttribute("aria-busy", "true") : e.removeAttribute("aria-busy")), si);
  await attesa("#a");
  await page.waitForTimeout(150);
  await attesa("#a", false);
  await page.waitForTimeout(500);
  assert.equal(await voce(), "", "annunciata un'attesa breve");
  for (const [s, parole] of [["#a", "In corso"], ["#b", "Invio in corso"], ["#c", "In corso"]]) {
    if (s === "#c") await page.evaluate(() => document.querySelector("#f").showModal());
    await attesa(s);
    await page.waitForTimeout(150);
    assert.equal(await voce(), "", `${s}: troppo presto`);
    await attesa(s); // l'app che ridice «occupato» non fa ripartire il conto
    await page.waitForTimeout(450);
    assert.equal(await voce(), parole, s);
    if (s === "#c") assert.equal(await page.locator("#f [aria-live]").count(), 1, "in una finestra la regione sta dentro");
    await attesa(s, false);
    await page.waitForTimeout(50);
    assert.equal(await voce(), "", `${s}: finita l'attesa`);
  }
  await contesto.close();
});

test("colori delle varianti: a riposo, sopra, premuto; dopo un tocco torna quello di riposo", async () => {
  const html = `<p><button class="btn" id="sec">Annulla</button></p><p><button class="btn pri" id="pri">Salva</button></p>
    <p><button class="btn nero" id="nero">Iscrivi</button></p><p><button class="btn pericolo" id="per">Elimina</button></p>`;
  const dopo = (page) => page.waitForTimeout(250);
  const { page, contesto } = await banco(misure(1440), html);
  const c = async (nome) => page.evaluate((v) => {
    const e = document.body.appendChild(document.createElement("i"));
    e.style.color = `var(${v})`;
    const r = getComputedStyle(e).color;
    e.remove();
    return r;
  }, `--${nome}`);
  const leggi = (s) => stile(page, s, ["backgroundColor", "color"]);
  const riposo = {
    "#sec": [await c("tasto"), await c("inchiostro")],
    "#pri": [await c("giallo"), await c("inchiostro")],
    "#nero": [await c("inchiostro"), await c("superficie")],
    "#per": [await c("tasto"), await c("errore")],
  };
  const sopra = { "#sec": await c("tasto-sopra"), "#pri": await c("giallo-sopra"), "#nero": await c("inchiostro-sopra") };
  sopra["#per"] = sopra["#sec"];
  for (const sel of Object.keys(riposo)) {
    assert.deepEqual(await leggi(sel), riposo[sel], `${sel} a riposo`);
    await page.locator(sel).hover();
    await dopo(page);
    assert.equal((await leggi(sel))[0], sopra[sel], `${sel} sopra`);
    await page.mouse.down();
    await dopo(page);
    assert.deepEqual(await leggi(sel), sel === "#per" ? [await c("errore"), await c("superficie")] : [sopra[sel], riposo[sel][1]], `${sel} premuto`);
    await page.mouse.up();
    await page.mouse.move(0, 0);
  }
  await contesto.close();
  const dito = await banco(misure(390), html);
  // il passaggio sta solo dentro (hover:hover) and (pointer:fine): si controlla nel foglio, anche dove il tocco simulato non basta
  assert.deepEqual(await dito.page.evaluate(() => {
    const fuori = [];
    const giro = (regole, dentro) => {
      for (const r of regole) {
        const qui = dentro || /hover: ?hover.*pointer: ?fine/.test(r.media?.mediaText ?? "");
        if (!qui && /\.btn\b.*:hover/.test(r.selectorText ?? "") && !r.selectorText.includes(".conferma")) fuori.push(r.selectorText);
        if (r.cssRules) giro(r.cssRules, qui);
      }
    };
    for (const f of document.styleSheets) giro(f.cssRules, false);
    return fuori;
  }), []);
  // su un Mac il browser può dichiarare il mouse anche col tocco simulato: lì il passaggio dopo il tocco è quello giusto
  const mouse = await dito.page.evaluate(() => matchMedia("(hover:hover) and (pointer:fine)").matches);
  for (const sel of Object.keys(riposo)) {
    await dito.page.locator(sel).tap();
    await dito.page.waitForFunction((s) => !document.querySelector(s).matches(":active"), sel);
    await dito.page.locator(sel).evaluate((e) => Promise.allSettled(e.getAnimations().map((a) => a.finished)));
    assert.deepEqual(await stile(dito.page, sel, ["backgroundColor", "color"]), mouse ? [sopra[sel], riposo[sel][1]] : riposo[sel], `${sel}: il passaggio resta attaccato al dito`);
  }
  await dito.contesto.close();
});

test("conferma: un pulsante su due righe non si accorcia; il fuoco c'è anche col clic senza fuoco; la domanda è il nome", async () => {
  const { page, contesto } = await banco(misure(360), `<div style="width:160px"><button class="btn" id="a" data-conferma="Sì">Azzera le presenze del mese di dicembre</button></div>
    <span id="suo">Azzeramento</span><button class="btn" id="b" data-conferma="Sì, azzera" aria-labelledby="suo">Azzera</button>`);
  const prima = await scatola(page, "#a");
  assert.ok(prima[1] > 60, "non è su più righe");
  await page.locator("#a").evaluate((e) => e.click()); // come Safari: il clic arriva senza dare il fuoco
  assert.deepEqual(await scatola(page, "#a"), prima);
  assert.equal(await page.locator("#a").textContent(), "Sì", "la domanda sta nel pulsante");
  assert.equal(await page.evaluate(() => document.activeElement.id), "a");
  assert.equal(await page.locator("#a").evaluate((e) => !e.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }))), true, "la pressione sposterebbe il fuoco");
  await page.locator("#b").click();
  assert.equal(await page.getByRole("button", { name: "Sì, azzera", exact: true }).count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#b").getAttribute("aria-labelledby"), "suo");
  await contesto.close();
});

test("l'etichetta segue il pulsante mentre si scorre; una foto non è un comando a icona; dopo la pressione lunga il menu di Android è fermo e il clic torna", async () => {
  const { page, contesto } = await banco(misure(390), BANCO + `<button class="btn ib" id="foto" aria-label="Apri la foto"><img alt="" src="data:,"><svg class="ic" aria-hidden="true"></svg></button><div style="height:3000px"></div>`);
  await page.locator("#foto").dispatchEvent("pointerover");
  assert.equal(await page.locator("#foto").getAttribute("title"), null);
  const lascia = await tieni(contesto, page, "#matita", 600);
  assert.equal(await page.locator("#matita").evaluate((e) => !e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }))), true);
  const distanza = async () => (await posto(page, "#matita")).y - (await posto(page, ".etichetta")).y;
  const d = await distanza();
  await page.evaluate(() => scrollBy(0, 40));
  await page.waitForTimeout(100);
  assert.ok(Math.abs((await distanza()) - d) <= 1, "l'etichetta è rimasta indietro");
  // rilascio senza clic: passato un momento il clic successivo vale
  await page.evaluate(() => document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })));
  await page.waitForTimeout(550);
  await page.locator("#semplice").evaluate((e) => e.click());
  assert.deepEqual(await fatti(page), ["semplice"]);
  await lascia();
  await contesto.close();
});

// il vicino si sposta quando il pulsante armato si allarga: il suo tocco non deve andare perso
const VICINI = `<div style="display:flex;gap:8px"><button type="button" class="btn pericolo" id="elimina" data-conferma="Sì, elimina">Elimina</button>
  <button type="button" class="btn ib" id="modifica" aria-label="Modifica">${ic("pencil")}</button></div><p style="margin-top:80px">Testo</p>`;
const armati = (page) => page.locator(".conferma").count();

for (const w of [360, 390, 412, 1440]) {
  test(`${w} px, conferma armata: il comando accanto scatta al primo colpo`, async () => {
    const { page, contesto } = await banco(misure(w), VICINI);
    const colpo = (sel) => (w < 760 ? page.locator(sel).tap() : page.locator(sel).click());
    const x = () => page.locator("#modifica").evaluate((e) => e.getBoundingClientRect().left);
    const prima = await x();
    await colpo("#elimina");
    assert.ok((await x()) > prima, "il banco deve far spostare il vicino");
    await colpo("#modifica");
    await page.waitForTimeout(100);
    assert.deepEqual(await fatti(page), ["modifica"]);
    assert.equal(await armati(page), 0);
    await contesto.close();
  });
}

test("conferma armata: mouse tenuto giù sul vicino, trascinato via, e Tab", async () => {
  const { page, contesto } = await banco(misure(1440), VICINI);
  await page.locator("#elimina").click();
  await page.locator("#modifica").hover();
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  assert.deepEqual(await fatti(page), ["modifica"]);
  assert.equal(await armati(page), 0);
  await page.locator("#elimina").click();
  await page.locator("#modifica").hover();
  await page.mouse.down();
  await page.mouse.move(600, 600); // nessun clic
  await page.mouse.up();
  await page.waitForTimeout(700);
  assert.equal(await armati(page), 0, "trascinato via");
  await page.locator("#elimina").click();
  await page.keyboard.press("Tab");
  assert.equal(await armati(page), 0, "col Tab subito");
  await contesto.close();
});

// acceso: lo cambia l'app, la libreria dà l'aspetto
const ACCESI = `
  <p><button type="button" class="btn" id="si" aria-pressed="true">Mi piace</button> <button type="button" class="btn" id="no" aria-pressed="false">Mi piace</button></p>
  <p><button type="button" class="btn ib" id="ib" aria-pressed="true" aria-label="Blocca">${ic("lock")}</button> <button type="button" class="btn" id="spento" aria-pressed="true" disabled>Avvisami</button> <button type="button" class="btn pericolo" id="per" aria-pressed="true">Blocca</button></p>
  <p><button type="button" class="btn pericolo" id="per-spento" aria-pressed="true" aria-disabled="true">Blocca</button> <button type="button" class="btn pericolo" id="per-attesa" aria-pressed="true" aria-busy="true">Blocca</button> <button type="button" class="btn pericolo" id="per-fermo" aria-pressed="true" disabled>Blocca</button></p>
  <header class="bar"><div class="bar-l"><h1 class="bar-title">Elenco</h1></div><div class="acts">
    <button type="button" class="btn" id="barra" aria-pressed="true">Filtra</button><button type="button" class="btn" id="barra-no" aria-pressed="false">Ordina</button></div></header>`;
const contorno = "rgb(28, 27, 25) 0px 0px 0px 2px inset", bianco = "rgb(255, 255, 255)";

test("acceso: bianco col contorno scuro di 2 px, anche solo icona, nella barra e col mouse sopra; spento resta com'era", async () => {
  for (const larghezza of [1440, 390]) {
    const { page, contesto } = await banco(misure(larghezza), ACCESI);
    for (const sel of ["#si", "#ib", "#barra"]) {
      assert.deepEqual(await stile(page, sel, ["backgroundColor", "boxShadow"]), [bianco, contorno], `${larghezza} ${sel}`);
      await page.locator(sel).hover();
      await page.waitForTimeout(300);
      assert.deepEqual(await stile(page, sel, ["backgroundColor", "boxShadow"]), [bianco, contorno], `${larghezza} ${sel} sopra`);
    }
    await page.mouse.move(0, 300);
    await page.waitForTimeout(300);
    assert.deepEqual(await stile(page, "#no", ["backgroundColor", "boxShadow"]), ["rgb(236, 233, 225)", "none"]);
    assert.deepEqual(await stile(page, "#barra-no", ["backgroundColor", "boxShadow"]), ["rgba(0, 0, 0, 0)", "none"]);
    assert.deepEqual(await stile(page, "#spento", ["opacity", "boxShadow"]), ["0.4", contorno]);
    // «pericolo» acceso, mentre lo si preme: bianco su rosso, non bianco su bianco
    await page.locator("#per").hover();
    await page.mouse.down();
    await page.waitForTimeout(300);
    assert.deepEqual(await stile(page, "#per", ["backgroundColor", "color"]), ["rgb(179, 38, 30)", bianco], `${larghezza} pericolo premuto`);
    await page.mouse.up();
    // bloccato non reagisce: resta com'era, contorno compreso
    for (const sel of ["#per-spento", "#per-attesa", "#per-fermo"]) {
      await page.locator(sel).hover();
      await page.mouse.down();
      await page.waitForTimeout(300);
      assert.deepEqual(await stile(page, sel, ["backgroundColor", "boxShadow"]), [bianco, contorno], `${larghezza} ${sel} premuto`);
      await page.mouse.up();
    }
    await contesto.close();
  }
});

test("acceso: nella pagina si accende e si spegne, il nome non cambia e il lettore di schermo lo dice", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390));
  const avvisami = page.getByRole("button", { name: "Avvisami", exact: true });
  assert.equal(await avvisami.getAttribute("aria-pressed"), "false");
  await avvisami.tap();
  assert.equal(await page.getByRole("button", { name: "Avvisami", exact: true, pressed: true }).count(), 1);
  await page.waitForTimeout(300);
  assert.deepEqual(await avvisami.evaluate((e) => [e.textContent.trim(), getComputedStyle(e).boxShadow]), ["Avvisami", contorno]);
  await avvisami.tap();
  assert.equal(await avvisami.getAttribute("aria-pressed"), "false");
  await contesto.close();
});

test("acceso, colori forzati: si distingue; spento e acceso insieme ha il bordo doppio", async () => {
  for (const colorScheme of ["light", "dark"]) {
    const { page, contesto } = await banco(misure(1440, { forcedColors: "active", colorScheme }), ACCESI);
    const fondo = async (sel) => (await stile(page, sel, ["backgroundColor"]))[0];
    for (const [si, no] of [["#si", "#no"], ["#barra", "#barra-no"], ["#ib", "#no"]]) assert.notEqual(await fondo(si), await fondo(no), `${si} ${colorScheme}`);
    assert.deepEqual(await stile(page, "#spento", ["borderTopWidth"]), ["2px"]);
    assert.notEqual(await fondo("#spento"), await fondo("#si"));
    await contesto.close();
  }
});

// conferma nella barra e disarmo da script
const FASE = `<header class="bar"><div class="bar-nav"><div class="bar-l"><span class="bar-title">Timer</span></div></div><div class="acts">
  <button type="button" class="btn" id="pausa">${ic("pencil", "piccola")}Pausa</button><button type="button" class="btn" id="salta">Salta fase</button>
  <form id="f"><button class="btn" id="fine" data-conferma="Sì, termina">${ic("trash", "piccola")}Termina</button></form></div></header>
  <div class="bar-finta"><button type="button" class="btn pericolo" id="fuori" data-conferma="Sì, elimina">Elimina</button></div>`;
const posti = (page) => page.locator(".acts .btn").evaluateAll((l) => l.map((e) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]));

test("conferma in .acts: niente si sposta né cambia misura, diventa nero e la domanda sta accanto", async () => {
  for (const larghezza of [360, 390, 900, 1440]) {
    const { page, contesto } = await banco(misure(larghezza), FASE);
    await page.waitForTimeout(100);
    const prima = await posti(page);
    await page.evaluate(() => { window.nodi = [...document.getElementById("fine").childNodes]; });
    await page.locator("#fine").click();
    await page.waitForTimeout(550);
    assert.deepEqual(await posti(page), prima, `${larghezza}`);
    assert.deepEqual(await etichette(page), ["Sì, termina"]);
    assert.deepEqual(await stile(page, "#fine", ["backgroundColor", "color"]), ["rgb(28, 27, 25)", "rgb(255, 255, 255)"]);
    assert.equal(await page.locator("#fine").evaluate((e) => window.nodi.every((n, i) => e.childNodes[i] === n) && e.textContent === "Termina" && !e.getAttribute("style")), true);
    assert.equal(await page.getByRole("button", { name: "Sì, termina", exact: true }).count(), 1);
    await page.locator('[aria-live="polite"]', { hasText: "Sì, termina" }).waitFor({ state: "attached" });
    const [e, b] = [await posto(page, ".etichetta"), await posto(page, "#fine")];
    assert.ok(e.y + e.height <= b.y || e.y >= b.y + b.height, "la domanda copre il pulsante");
    await page.locator("#fine").click();
    assert.deepEqual(await fatti(page), ["fine", "invio:fine"]);
    assert.deepEqual(await etichette(page), []);
    await page.locator("#fuori").click(); // fuori da .acts la domanda sta nel pulsante
    assert.equal(await page.locator("#fuori").textContent(), "Sì, elimina");
    await contesto.close();
  }
});

test("conferma su un btn nero: diventa bianco col contorno scuro, anche in colori forzati", async () => {
  const html = `<header class="bar"><div class="bar-nav"><div class="bar-l"><span class="bar-title">Timer</span></div></div><div class="acts">
    <button type="button" class="btn nero" id="n" data-conferma="Sì, chiudi">Chiudi</button></div></header>
    <p><button type="button" class="btn nero ib" id="ib" aria-label="Elimina" data-conferma="Sì, elimina">${ic("trash")}</button></p>`;
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await banco(misure(larghezza), html);
    for (const sel of ["#n", "#ib"]) {
      await page.locator(sel).click();
      await page.waitForTimeout(300);
      const [fondo, testo, ombra] = await stile(page, sel, ["backgroundColor", "color", "boxShadow"]);
      assert.deepEqual([fondo, testo], ["rgb(255, 255, 255)", "rgb(28, 27, 25)"], sel);
      assert.equal(ombra, "rgb(28, 27, 25) 0px 0px 0px 2px inset", sel);
      await page.evaluate(() => window.pindot.disarma());
      await page.waitForTimeout(550);
    }
    await contesto.close();
  }
  const { page, contesto } = await banco(misure(1440, { forcedColors: "active" }), html);
  for (const sel of ["#n", "#ib"]) {
    const riposo = await stile(page, sel, ["backgroundColor", "color"]);
    await page.locator(sel).click();
    await page.waitForTimeout(300);
    const armati = await stile(page, sel, ["backgroundColor", "color"]);
    assert.notEqual(armati[0], riposo[0], `${sel}: fondo`);
    assert.notEqual(armati[1], armati[0], `${sel}: testo sul fondo`);
    await page.evaluate(() => window.pindot.disarma());
    await page.waitForTimeout(550);
  }
  await contesto.close();
});

test("window.pindot.disarma() toglie la conferma in attesa", async () => {
  const { page, contesto } = await banco(misure(390), FASE);
  for (const sel of ["#fine", "#fuori"]) {
    const nome = await page.locator(sel).textContent();
    await page.locator(sel).click();
    await page.evaluate(() => window.pindot.disarma());
    assert.equal(await armato(page, sel), false);
    assert.deepEqual([await page.locator(sel).textContent(), await page.locator(sel).getAttribute("aria-label"), await etichette(page)], [nome, null, []]);
    await page.waitForTimeout(550);
    await page.evaluate(() => { window.fatti = []; });
    await page.locator(sel).click(); // di nuovo il primo tocco
    assert.deepEqual(await fatti(page), []);
    await page.evaluate(() => { window.pindot.disarma(); window.pindot.disarma(); });
  }
  await contesto.close();
});

test("role=radio con aria-checked=true ha l'aspetto di aria-pressed=true: da solo, in barra, su tinta, da passo, in colori forzati", async () => {
  const coppia = (id, classi = "btn", altro = "") => `<button type="button" class="${classi}" id="${id}-p" aria-pressed="true" ${altro}>Elenco</button><button type="button" class="${classi}" id="${id}-r" role="radio" aria-checked="true" ${altro}>Elenco</button>`;
  const html = `<div>${coppia("solo")}</div><div>${coppia("nero", "btn nero")}</div><div>${coppia("spento", "btn", 'aria-disabled="true"')}</div><div>${coppia("passo", "btn passo")}</div>
    <div class="acts">${coppia("barra")}</div><div class="messaggio tinta-verde"><div class="messaggio-az">${coppia("tinta")}</div></div>
    <button type="button" class="btn" id="no" role="radio" aria-checked="false">Griglia</button><button type="button" class="btn" id="liscio">Griglia</button>`;
  const nomi = ["backgroundColor", "boxShadow", "color", "borderTopWidth", "borderTopColor"];
  for (const altro of [{}, { forcedColors: "active" }]) {
    const { page, contesto } = await banco(misure(1440, altro), html);
    const di = (id) => page.locator(`#${id}`).evaluate((e, nomi) => nomi.map((n) => getComputedStyle(e)[n]), nomi);
    const sopra = async (id) => { await page.locator(`#${id}`).hover({ force: true }); await page.waitForTimeout(200); return di(id); };
    for (const id of ["solo", "nero", "spento", "passo", "barra", "tinta"]) {
      assert.deepEqual(await di(`${id}-r`), await di(`${id}-p`), id);
      assert.deepEqual(await sopra(`${id}-r`), await sopra(`${id}-p`), `${id}, mouse sopra`);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(200);
    }
    assert.deepEqual(await di("no"), await di("liscio"));
    assert.notDeepEqual(await di("solo-r"), await di("liscio"));
    await contesto.close();
  }
});

test("disarma() non cancella un annuncio aria-live diverso da quello della conferma", async () => {
  const { page, contesto } = await banco(misure(1440), '<button type="button" class="btn" id="del" data-conferma="Sicuro?">Elimina</button>');
  await page.locator("#del").click();
  await page.waitForTimeout(150);
  await page.evaluate(() => window.avviso("Esportazione finita"));
  await page.waitForTimeout(300);
  assert.equal(await page.locator("[aria-live]").textContent(), "Esportazione finita");
  await page.evaluate(() => window.pindot.disarma());
  assert.equal(await page.locator("[aria-live]").textContent(), "Esportazione finita");
  await contesto.close();
});

test("nudo a-filo: la parola o l'icona sul filo dalle due parti, anche in un modulo largo quanto il contenuto", async () => {
  const righe = [["parola", "", "Togli il filtro"], ["prima", "", `${ic("pencil")}Togli il filtro`], ["dopo", "", `Togli il filtro${ic("chevron-right", "piccola")}`], ["piccolo", " piccolo", `${ic("x", "piccola")}Togli il filtro`],
    ["icona", " ib", ic("pencil")], ["iconaP", " ib piccolo", ic("x", "piccola")]];
  const html = righe.map(([id, c, dentro]) => `<div style="display:flex;margin:20px 40px" class="riga"><form><button type="button" class="btn nudo a-filo${c}" id="${id}" ${c.includes("ib") ? 'aria-label="Modifica"' : ""}>${dentro}</button></form></div>`).join("")
    + `<div style="width:220px;margin:20px 40px" class="riga"><button type="button" class="btn nudo a-filo" id="lungo">Prepara la ricevuta per l’iscrizione al coordinamento</button></div>`;
  for (const [w, hash] of [[1440, ""], [1440, "#compatta"], [390, ""], [320, "#grande"]]) {
    const { page, contesto, errori } = await banco(misure(w), html, hash);
    const r = await page.evaluate(() => [...document.querySelectorAll(".riga .btn")].map((b) => {
      const g = b.closest(".riga").getBoundingClientRect(), q = b.getBoundingClientRect();
      const pezzi = [...b.childNodes].map((n) => {
        if (n.nodeType === 1) return [n.getBoundingClientRect()];
        const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()];
      }).flat();
      return { id: b.id, riga: g.width, sinistra: Math.min(...pezzi.map((p) => p.left)) - g.left, destra: Math.max(...pezzi.map((p) => p.right)) - g.left, form: (b.closest("form") || b.parentElement).getBoundingClientRect().width,
        alto: q.height, minimo: parseFloat(getComputedStyle(b).minHeight), sporge: g.left - q.left, fondo: getComputedStyle(b).backgroundColor };
    }));
    for (const b of r) {
      const n = `${w}${hash} ${JSON.stringify(b)}`;
      assert.ok(Math.abs(b.sinistra) <= 1, `${n}: a sinistra`);
      assert.ok(b.sporge > 0 && b.fondo === "rgba(0, 0, 0, 0)", n);
      if (b.id === "lungo") { assert.ok(b.destra <= b.riga + 1, n); continue; }
      assert.ok(Math.abs(b.destra - b.form) <= 1, `${n}: a destra`);
      assert.ok(b.alto <= b.minimo + .5, `${n}: su due righe`);
    }
    assert.deepEqual(errori, []);
    await contesto.close();
  }
  // senza a-filo resta com'era
  const { page, contesto } = await banco(misure(1440), '<p><button type="button" class="btn nudo" id="n">Apri</button></p>');
  assert.deepEqual(await stile(page, "#n", ["marginLeft", "marginRight", "maxWidth"]), ["0px", "0px", "100%"]);
  await contesto.close();
});
