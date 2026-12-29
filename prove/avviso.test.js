// Avviso breve: testo, comandi, durata e pause, posto sullo schermo, finestre, fuoco, server, tinte.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { RADICE, avvia, misure, apri, esamina } = require("./aiuto");

const PAGINA = "campionario/pezzi/avviso.html";
const VIVO = ".toast:not(.cam-fermo)";
const NUMERO = "1.284.567.890,45 €";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

// la pagina aperta, con le durate accorciate se si passano (in millisecondi: testo, con comando)
async function pagina(larghezza = 1440, altro = {}, durate) {
  const r = await apri(amb.browser, amb.url(PAGINA), misure(larghezza, altro));
  if (durate) await accorcia(r.page, ...durate);
  return r;
}
const accorcia = (page, testo, azione = testo) => page.addStyleTag({ content: `:root{--durata-avviso:${testo}ms;--durata-avviso-azione:${azione}ms;--durata-normale:60ms;--durata-foglio:60ms}` });
const aspetta = (page, ms) => page.waitForTimeout(ms);
const quanti = (page) => page.locator(VIVO).count();
const chiudi = async ({ contesto, errori }) => { assert.deepEqual(errori, []); await contesto.close(); };

// una finestra minima, come sarà quella del pezzo «finestra»
const finestra = (page, id = "f", altro = "") => page.evaluate(([id, altro]) => {
  document.body.insertAdjacentHTML("beforeend", `<dialog class="foglio" id="${id}" aria-label="Prova" style="${altro}"><div class="sh-body">Testo</div><div class="sh-foot" style="padding:var(--spazio-4)"><button type="button" class="btn pri">Salva</button></div></dialog>`);
}, [id, altro]);
const apriF = (page, id = "f") => page.evaluate((id) => document.getElementById(id).showModal(), id);
const chiudiF = (page, id = "f") => page.evaluate((id) => document.getElementById(id).close(), id);
const dove = (page) => page.locator(VIVO).evaluate((t) => t.parentElement.id || t.parentElement.tagName);
// l'avviso è la cosa che si tocca nel suo centro (quindi sopra il velo e non inerte)
const siTocca = (page) => page.locator(VIVO).evaluate((t) => {
  const r = t.getBoundingClientRect();
  return t.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
});

test("solo testo, mai HTML; lo dice la regione unica, una volta, anche due volte di fila", async () => {
  const r = await pagina();
  await r.page.evaluate(() => {
    window.detto = [];
    const voce = document.querySelector("[aria-live]");
    new MutationObserver(() => detto.push(voce.textContent)).observe(voce, { childList: true });
    avviso('<img src="x" onerror="window.male=1">');
  });
  assert.equal(await r.page.locator(VIVO + " span").textContent(), '<img src="x" onerror="window.male=1">');
  assert.equal(await r.page.locator(VIVO + " img").count(), 0);
  await aspetta(r.page, 350);
  await r.page.evaluate(() => { detto.length = 0; avviso("Salvato"); });
  await aspetta(r.page, 350);
  await r.page.evaluate(() => avviso("Salvato"));
  await aspetta(r.page, 350);
  assert.deepEqual(await r.page.evaluate(() => detto.filter(Boolean)), ["Salvato", "Salvato"]);
  assert.deepEqual(await r.page.evaluate(() => detto.slice(-2)), ["", "Salvato"], "si svuota prima di ripetere");
  // una sola regione viva lo contiene: né role=status sull'avviso né una seconda regione
  assert.equal(await r.page.evaluate(() => [...document.querySelectorAll("[aria-live],[role=status],[role=alert]")].filter((e) => e.textContent.includes("Salvato")).length), 1);
  assert.equal(await r.page.locator(VIVO).getAttribute("role"), null);
  await chiudi(r);
});

test("↶ col nome «Annulla», parola, collegamento; chi preme lo vede sparire subito", async () => {
  const r = await pagina();
  await r.page.evaluate(() => { avviso("Spesa eliminata", () => { window.restavano = document.querySelectorAll(".toast:not(.cam-fermo)").length; }); });
  const b = r.page.locator(VIVO + " button");
  assert.deepEqual(await b.evaluate((b) => [b.className, b.type, b.getAttribute("aria-label"), b.textContent]), ["btn ib", "button", "Annulla", ""]);
  await b.hover();
  assert.equal(await b.getAttribute("title"), "Annulla");
  await b.click();
  assert.equal(await r.page.evaluate(() => restavano), 0, "l'avviso c'era ancora quando è partita la funzione");

  await r.page.evaluate(() => { avviso("Non riuscito", () => { window.riprovato = true; }, "Riprova"); });
  assert.deepEqual(await r.page.locator(VIVO + " button").evaluate((b) => [b.className, b.textContent]), ["btn", "Riprova"]);
  await r.page.locator(VIVO + " button").click();
  assert.equal(await r.page.evaluate(() => riprovato), true);
  assert.equal(await quanti(r.page), 0);

  const el = await r.page.evaluate(() => avviso("Nel cestino", null, "Apri", "#cestino").className);
  assert.equal(el, "toast", "restituisce l'elemento");
  assert.deepEqual(await r.page.locator(VIVO + " a").evaluate((a) => [a.className, a.getAttribute("href"), a.textContent]), ["btn", "#cestino", "Apri"]);
  await r.page.locator(VIVO + " a").click();
  assert.equal(await r.page.evaluate(() => location.hash), "#cestino");
  await chiudi(r);
});

test("↶ comparso sotto il dito: il secondo tocco di un doppio non annulla", async () => {
  const r = await pagina(390);
  const { page } = r;
  const posto = await page.evaluate(() => {
    window.annullati = 0;
    avviso("Fatto", () => annullati++);
    return new Promise((ok) => setTimeout(() => { const b = document.querySelector(".toast:not(.cam-fermo) button").getBoundingClientRect(); document.querySelector(".toast:not(.cam-fermo)").remove(); ok({ x: b.x + b.width / 2, y: b.y + b.height / 2 }); }, 500));
  });
  await page.evaluate(({ x, y }) => {
    document.body.insertAdjacentHTML("beforeend", `<button type="button" id="fa" style="position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px">Fa</button>`);
    fa.onclick = () => avviso("Fatto", () => annullati++);
  }, posto);
  await page.touchscreen.tap(posto.x, posto.y);
  await aspetta(page, 300);
  assert.equal(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest(".toast button"), posto), true, "↶ è sotto il dito");
  await page.touchscreen.tap(posto.x, posto.y);
  await aspetta(page, 100);
  assert.equal(await page.evaluate(() => annullati), 0);
  await aspetta(page, 500);
  await page.touchscreen.tap(posto.x, posto.y);
  assert.equal(await page.evaluate(() => annullati), 1);
  await chiudi(r);
});

test("il disegno di ↶ scritto nello script è undo-2 di icone.svg", async () => {
  const r = await pagina();
  const nelFile = fs.readFileSync(path.join(RADICE, "pindot/icone.svg"), "utf8").match(/<symbol id="undo-2" viewBox="([^"]+)">(.*?)<\/symbol>/);
  const [vista, disegno] = await r.page.evaluate(() => {
    const svg = avviso("x", () => {}).querySelector("svg");
    return [svg.getAttribute("viewBox"), svg.innerHTML.replace(/><\/path>/g, "/>")];
  });
  assert.deepEqual([vista, disegno], [nelFile[1], nelFile[2]]);
  await chiudi(r);
});

test("uno alla volta; 5 secondi solo testo, 8 con un comando, poi se ne va", async () => {
  const r = await pagina();
  const attese = await r.page.evaluate(() => [["a"], ["b", () => {}]].map((x) => avviso(...x).getAnimations().find((a) => !a.animationName).effect.getTiming().delay));
  assert.deepEqual(attese, [5000, 8000]);
  assert.equal(await quanti(r.page), 1);
  await accorcia(r.page, 250, 900);
  await r.page.evaluate(() => { avviso("solo testo"); });
  await aspetta(r.page, 600);
  assert.equal(await quanti(r.page), 0);
  await r.page.evaluate(() => { avviso("con comando", () => {}); });
  await aspetta(r.page, 600);
  assert.equal(await quanti(r.page), 1, "con un comando dura di più");
  await aspetta(r.page, 700);
  assert.equal(await quanti(r.page), 0);
  await chiudi(r);
});

test("si ferma col mouse sopra, col fuoco dentro, a conferma armata e a scheda nascosta", async () => {
  const r = await pagina(1440, {}, [2000, 300]); // tutti gli avvisi qui hanno un comando; la conferma resta armata 2 s
  const { page } = r;
  const nuovo = () => page.evaluate(() => { avviso("Spesa eliminata", () => { window.fatto = (window.fatto || 0) + 1; }); });
  const resta = async (perche) => { await aspetta(page, 700); assert.equal(await quanti(page), 1, perche); };
  const vaVia = async () => { await aspetta(page, 700); assert.equal(await quanti(page), 0); };

  await nuovo();
  await page.locator(VIVO + " span").hover();
  await resta("col mouse sopra");
  await page.mouse.move(10, 10);
  await vaVia();

  await nuovo();
  await page.locator(VIVO + " button").focus();
  await resta("col fuoco dentro");
  await page.evaluate(() => document.activeElement.blur());
  await vaVia();

  await nuovo();
  await page.locator(VIVO + " button").evaluate((b) => b.classList.add("conferma")); // senza fuoco né mouse
  await resta("a conferma armata");
  await page.locator(VIVO + " button").evaluate((b) => b.classList.remove("conferma"));
  await vaVia();

  await page.evaluate(() => Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.nascosta }));
  await nuovo();
  await page.evaluate(() => { window.nascosta = true; document.dispatchEvent(new Event("visibilitychange")); });
  await resta("a scheda nascosta");
  await page.evaluate(() => { window.nascosta = false; document.dispatchEvent(new Event("visibilitychange")); });
  await vaVia();

  // la conferma a due tocchi vera, sul pulsante dell'avviso
  await nuovo();
  await page.locator(VIVO + " button").evaluate((b) => b.setAttribute("data-conferma", "Sì, annulla"));
  await page.locator(VIVO + " button").click();
  assert.equal(await page.locator(".etichetta").textContent(), "Sì, annulla");
  await page.mouse.move(10, 10);
  await resta("armato");
  assert.equal(await page.evaluate(() => window.fatto || 0), 0, "il primo tocco non fa niente");
  await page.locator(VIVO + " button").click();
  assert.equal(await page.evaluate(() => window.fatto), 1);
  assert.equal(await quanti(page), 0);
  assert.equal(await page.locator(".etichetta").count(), 0);
  await chiudi(r);
});

test("fermato mentre se ne va, torna intero", async () => {
  const r = await pagina();
  await r.page.addStyleTag({ content: ":root{--durata-avviso:200ms;--durata-normale:3000ms}" });
  await r.page.evaluate(() => { avviso("Spesa eliminata"); });
  await aspetta(r.page, 1200);
  const opaco = () => r.page.locator(VIVO).evaluate((t) => Number(getComputedStyle(t).opacity));
  assert.ok(await opaco() < 0.9, "stava uscendo");
  await r.page.locator(VIVO).hover({ force: true });
  await aspetta(r.page, 100);
  assert.equal(await opaco(), 1);
  await chiudi(r);
});

test("col dito: il tocco non lo lascia fermo, e dopo ↶ non resta nessun anello", async () => {
  const r = await pagina(390, {}, [300]);
  await r.page.evaluate(() => { avviso("Indirizzo copiato"); });
  await r.page.locator(VIVO + " span").tap();
  await aspetta(r.page, 700);
  assert.equal(await quanti(r.page), 0);
  await r.page.locator("[data-esempio=annulla]").first().tap();
  await r.page.locator(VIVO + " button").tap();
  assert.equal(await r.page.locator(VIVO + " span").textContent(), "Ripristinata");
  assert.equal(await r.page.evaluate(() => document.querySelectorAll(":focus-visible").length), 0);
  await chiudi(r);
});

test("il fuoco che era sul comando torna dov'era, anche se arriva un altro avviso", async () => {
  const r = await pagina();
  const { page } = r;
  const chi = page.locator("[data-esempio=annulla]").first();
  const nelPosto = () => chi.evaluate((b) => document.activeElement === b);
  await chi.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(VIVO + " button").evaluate((b) => document.activeElement === b), true, "un Tab dal comando premuto arriva a ↶");
  await page.keyboard.press("Enter");
  assert.equal(await nelPosto(), true, "dopo ↶");
  await page.evaluate(() => { avviso("x", () => {}); });
  await page.locator(VIVO + " button").focus();
  await page.evaluate(() => { avviso("un altro"); });
  assert.equal(await nelPosto(), true, "sostituito");
  // chi l'aveva non c'è più: nessun errore
  await page.evaluate(() => { avviso("x", () => {}); });
  await page.locator(VIVO + " button").focus();
  await chi.evaluate((b) => b.remove());
  await page.keyboard.press("Enter");
  assert.equal(await quanti(page), 0);
  // il comando sparisce dopo l'avviso: ↶ resta raggiungibile col Tab, in fondo alla pagina
  const altro = page.locator("[data-esempio=parola]");
  await altro.focus();
  await page.evaluate(() => { avviso("x", () => {}); });
  await altro.evaluate((b) => b.remove());
  let arrivato = false;
  for (let i = 0; i < 30 && !arrivato; i++) {
    await page.keyboard.press("Tab");
    arrivato = await page.evaluate(() => !!document.activeElement.closest(".toast:not(.cam-fermo)"));
  }
  assert.equal(arrivato, true, "comando sparito");
  await chiudi(r);
});

test("chiamato da una voce di menu ancora aperto: dal ⋯, che riprende il fuoco, un Tab arriva a ↶", async () => {
  const r = await pagina();
  const { page } = r;
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = `<button type="button" class="btn" id="tre" popovertarget="m" aria-haspopup="menu">Altre azioni</button>
      <dialog class="menu" id="m" popover aria-label="Azioni"><a class="menu-v" href="#x">Archivia</a><button type="button" class="menu-v" data-conferma="Sì, elimina">Elimina</button></dialog>`;
    document.getElementById("tre").insertAdjacentHTML("afterend", '<button type="button" class="btn">Dopo</button>'); // il menu sta dopo altri comandi, come vuole PEZZI.md
    document.getElementById("m").addEventListener("click", (e) => { e.preventDefault(); avviso("Fatto", () => {}); });
  });
  for (const [voce, tasti] of [["collegamento", ["Enter"]], ["conferma", ["ArrowDown", "Enter", "Enter"]]]) {
    await page.locator("#tre").focus();
    await page.keyboard.press("Enter");
    for (const t of tasti) await page.keyboard.press(t);
    await aspetta(page, 100);
    assert.equal(await page.evaluate(() => document.activeElement.id), "tre", voce);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(VIVO + " button").evaluate((b) => document.activeElement === b), true, voce);
  }
  await chiudi(r);
});

test("in basso al centro, e sopra la pillola dei comandi del telefono anche su più righe", async () => {
  const posto = (page) => page.locator(VIVO).evaluate((t) => {
    const r = t.getBoundingClientRect();
    return { centro: r.x + r.width / 2, sotto: innerHeight - r.bottom, alto: r.y, basso: r.bottom };
  });
  const barra = (page, n) => page.evaluate((n) => {
    document.body.insertAdjacentHTML("afterbegin", `<header class="bar"><div class="bar-l"><h1 class="bar-title">Titolo</h1></div><div class="acts">${'<button type="button" class="btn">Comando lungo</button>'.repeat(n)}</div></header>`);
  }, n);
  let r = await pagina(1440);
  await r.page.evaluate(() => { avviso("Indirizzo copiato"); });
  await aspetta(r.page, 450);
  let p = await posto(r.page);
  assert.ok(Math.abs(p.centro - 720) < 1 && Math.abs(p.sotto - 24) < 1, JSON.stringify(p));
  await chiudi(r);

  for (const n of [1, 6]) {
    r = await pagina(390);
    await barra(r.page, n);
    await aspetta(r.page, 100);
    await r.page.evaluate(() => { avviso("Indirizzo copiato"); });
    await aspetta(r.page, 450);
    p = await posto(r.page);
    const comandi = await r.page.locator(".bar > .acts").boundingBox();
    assert.ok(comandi.height > (n > 1 ? 90 : 40), "la pillola non è alta come atteso");
    assert.ok(p.basso <= comandi.y - 7 && p.basso >= comandi.y - 12, `${n} comandi: ${p.basso} contro ${comandi.y}`);
    await chiudi(r);
  }
});

test("testo lunghissimo a 360 col testo grande: a capo, tutto dentro, il titolo resta scoperto", async () => {
  for (const etichetta of [null, "Apri il cestino delle iscrizioni eliminate"]) {
    const r = await pagina(360, { viewport: { width: 360, height: 640 } });
    const { page } = r;
    await page.evaluate(([etichetta, numero]) => {
      document.documentElement.classList.add("grande");
      document.body.insertAdjacentHTML("afterbegin", '<header class="bar"><div class="bar-l"><h1 class="bar-title">Titolo</h1></div></header>');
      avviso(`Precipitevolissimevolmenteprecipitevolissimevolmente ${numero} ` + "iscrizione al coordinamento interprovinciale ".repeat(8), () => {}, etichetta);
    }, [etichetta, NUMERO]);
    await aspetta(page, 450);
    const m = await page.locator(VIVO).evaluate((t) => {
      const q = (e) => e.getBoundingClientRect(), a = q(t), b = q(t.querySelector("button")), s = t.querySelector("span");
      return { dentro: a.left >= 0 && a.right <= innerWidth && b.left >= a.left && b.right <= a.right && b.top >= a.top && b.bottom <= a.bottom,
        largo: s.scrollWidth <= s.clientWidth, sottoIlTitolo: a.top >= q(document.querySelector(".bar-l")).bottom, pagina: document.documentElement.scrollWidth,
        // si legge tutto: o il testo ci sta, o si scorre
        legge: s.scrollHeight <= s.clientHeight || getComputedStyle(s).overflowY === "auto" };
    });
    assert.deepEqual(m, { dentro: true, largo: true, sottoIlTitolo: true, pagina: 360, legge: true }, String(etichetta));
    const e = await page.evaluate(esamina, true);
    assert.deepEqual([e.contrasti, e.piccoli], [[], []]);
    await chiudi(r);
  }
});

test("sopra la tastiera del telefono; lo zoom con le dita non lo sposta", async () => {
  const contesto = await amb.browser.newContext(misure(390));
  await contesto.addInitScript(() => {
    const finta = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => finta });
  });
  const page = await contesto.newPage();
  await page.goto(amb.url(PAGINA));
  await page.evaluate(() => { avviso("Indirizzo copiato"); });
  const sotto = async (altezza, scala) => {
    await page.evaluate(([altezza, scala]) => { Object.assign(visualViewport, { height: altezza, scale: scala }); visualViewport.dispatchEvent(new Event("resize")); }, [altezza, scala]);
    await aspetta(page, 500);
    return page.locator(VIVO).evaluate((t) => Math.round(innerHeight - t.getBoundingClientRect().bottom));
  };
  assert.equal(await sotto(500, 1), 344 + 8);
  assert.equal(await sotto(422, 2), 24);
  assert.equal(await sotto(844, 1), 24);
  await contesto.close();
});

test("con una finestra aperta ci entra: si vede sopra il velo, si tocca, si sente; chiusa, torna alla pagina", async () => {
  const r = await pagina();
  const { page } = r;
  await finestra(page);
  await apriF(page);
  // aperta e subito l'avviso, nello stesso giro
  await page.evaluate(() => { document.getElementById("f").close(); document.getElementById("f").showModal(); avviso("Spesa eliminata", () => { window.disfatto = true; }); });
  await aspetta(page, 450);
  assert.equal(await dove(page), "f");
  assert.equal(await siTocca(page), true);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#f [aria-live]")].map((e) => e.textContent).join()), "Spesa eliminata");
  await chiudiF(page);
  await aspetta(page, 100);
  assert.equal(await dove(page), "BODY");
  assert.equal(await page.locator(VIVO).isVisible(), true);
  assert.equal(await siTocca(page), true);
  // la finestra si apre mentre l'avviso c'è
  await apriF(page);
  await aspetta(page, 100);
  assert.equal(await dove(page), "f");
  assert.equal(await siTocca(page), true);
  await page.locator(VIVO + " button").click();
  assert.equal(await page.evaluate(() => disfatto), true);
  assert.equal(await page.evaluate(() => document.getElementById("f").open), true);
  // salva e chiude nello stesso giro: l'avviso resta nella pagina e si sente
  await page.evaluate(() => { avviso("Salvato"); document.getElementById("f").close(); });
  await aspetta(page, 350);
  assert.equal(await dove(page), "BODY");
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("body > [aria-live]")].map((e) => e.textContent).join()), "Salvato");
  await chiudi(r);
});

test("parla() si sente anche se l'elemento è in una finestra chiusa, o sotto un'altra finestra", async () => {
  const r = await pagina();
  const { page } = r;
  await finestra(page, "a");
  await finestra(page, "b");
  const detto = async () => {
    await page.evaluate(() => window.pindot.parla(document.querySelector("#a .sh-body"), "Esportazione finita"));
    await aspetta(page, 200);
    return page.evaluate(() => [...document.querySelectorAll("[aria-live]")].filter((e) => e.textContent === "Esportazione finita").map((e) => e.parentElement.id || e.parentElement.tagName));
  };
  await apriF(page, "a");
  assert.deepEqual(await detto(), ["a"]);
  await chiudiF(page, "a");
  await aspetta(page, 100);
  assert.deepEqual(await detto(), ["BODY"], "finestra chiusa");
  await apriF(page, "b");
  await aspetta(page, 100);
  assert.deepEqual(await detto(), ["b"], "un'altra finestra sopra");
  // appena aperta, nello stesso giro
  await chiudiF(page, "b");
  await aspetta(page, 100);
  // con un elemento della pagina: da uno dentro la finestra ci arriverebbe comunque
  await page.evaluate(() => { document.getElementById("a").showModal(); window.pindot.parla(document.body, "Subito"); });
  assert.equal(await page.evaluate(() => document.querySelector("#a [aria-live]") !== null), true);
  await chiudi(r);
});

test("parla() e subito la chiusura della finestra: il testo arriva fuori, dove si sente", async () => {
  const r = await pagina();
  const { page } = r;
  const dove = (testo) => page.evaluate((testo) => [...document.querySelectorAll("[aria-live]")].filter((e) => e.textContent === testo).map((e) => e.parentElement.tagName), testo);
  for (const [id, togli] of [["a", false], ["b", true]]) {
    await finestra(page, id);
    await apriF(page, id);
    await page.evaluate(([id, togli]) => {
      const f = document.getElementById(id);
      window.pindot.parla(f.querySelector(".sh-body"), "40 di 40"); // superato subito: non deve tornare sopra
      window.pindot.parla(f.querySelector(".sh-body"), "Finita " + id);
      f.close();
      if (togli) f.remove();
    }, [id, togli]);
    await aspetta(page, 400);
    assert.deepEqual(await dove("Finita " + id), ["BODY"], togli ? "tolta" : "chiusa");
  }
  await chiudi(r);
});

test("due finestre: sta in quella aperta per ultima; un menu non modale non lo prende; una finestra tolta non lo porta via", async () => {
  const r = await pagina();
  const { page } = r;
  await finestra(page, "a");
  await finestra(page, "b");
  await apriF(page, "b"); // l'ordine di apertura è l'opposto di quello nella pagina
  await apriF(page, "a");
  await page.evaluate(() => { avviso("Spesa eliminata", () => {}); });
  assert.equal(await dove(page), "a");
  await chiudiF(page, "a");
  await aspetta(page, 100);
  assert.equal(await dove(page), "b");
  assert.equal(await siTocca(page), true);
  await chiudiF(page, "b");
  await aspetta(page, 100);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<dialog id="m" popover aria-label="Menu">voci</dialog>');
    document.getElementById("m").showPopover();
  });
  await aspetta(page, 100);
  assert.equal(await dove(page), "BODY");
  await page.evaluate(() => document.getElementById("m").remove());
  await apriF(page, "a");
  await aspetta(page, 100);
  await page.evaluate(() => document.getElementById("a").remove());
  await aspetta(page, 100);
  assert.equal(await dove(page), "BODY");
  assert.equal(await siTocca(page), true);
  // tolto dall'app: non torna
  await page.evaluate(() => document.querySelector(".toast:not(.cam-fermo)").remove());
  await apriF(page, "b");
  await aspetta(page, 100);
  assert.equal(await quanti(page), 0);
  await chiudi(r);
});

test("non copre il piede della finestra, anche con la pagina scorsa; se non lo tocca resta in basso", async () => {
  const rett = (page) => page.evaluate(() => {
    const t = document.querySelector(".toast:not(.cam-fermo)").getBoundingClientRect(), p = document.querySelector("#f .sh-foot").getBoundingClientRect();
    return { basso: t.bottom, alto: t.y, piede: p.y, pienoBasso: innerHeight - t.bottom };
  });
  // dal basso, come sul telefono
  let r = await pagina(390);
  await finestra(r.page, "f", "margin:auto 0 0;width:100%;max-width:100%;border:0;padding:0");
  await r.page.evaluate(() => scrollTo(0, 600));
  await apriF(r.page);
  await r.page.evaluate(() => { avviso("Spesa eliminata", () => {}); });
  await aspetta(r.page, 500);
  let m = await rett(r.page);
  assert.ok(Math.abs(m.piede - 8 - m.basso) < 1.5, JSON.stringify(m));
  await chiudi(r);
  // piccola, al centro: il piede non c'entra
  r = await pagina(1440);
  await finestra(r.page);
  await apriF(r.page);
  await r.page.evaluate(() => { avviso("Spesa eliminata", () => {}); });
  await aspetta(r.page, 500);
  m = await rett(r.page);
  assert.ok(Math.abs(m.pienoBasso - 24) < 1, JSON.stringify(m));
  await chiudi(r);
});

test("col dito sta sopra il menu a foglio; se il foglio è troppo alto, in fondo si fa posto per scorrere fino all'ultima voce", async () => {
  // il telefono in piedi (sopra il foglio c'è posto) e coricato (non c'è); poi la fascia critica, col foglio che lascia sopra
  // quanto l'avviso ma non anche lo stacco di --spazio-2: solo testo (alto 44) a 48 px dall'alto, con ↶ (alto 52) a 56
  for (const [larghezza, altezza, voci, sta, testo, cima] of [[390, 844, 3, true], [667, 375, 7, false], [390, 700, 14, false, true, 48], [390, 700, 14, false, false, 56]]) {
    const r = await pagina(larghezza, { viewport: { width: larghezza, height: altezza } });
    const { page } = r;
    await page.evaluate((voci) => document.querySelector("main").insertAdjacentHTML("afterbegin",
      `<button type="button" class="btn" id="tre" popovertarget="m">Altre azioni</button><dialog class="menu" id="m" popover aria-label="Azioni">${'<button type="button" class="menu-v">Elimina</button>'.repeat(voci)}</dialog>`), voci);
    const sotto = () => page.locator("#m").evaluate((m) => getComputedStyle(m).paddingBottom);
    if (cima) await page.locator("#m").evaluate((m, cima) => { m.style.maxHeight = `calc(100dvh - ${cima}px)`; }, cima);
    await page.evaluate((testo) => { avviso("Rullo eliminato", testo ? undefined : () => {}); }, testo);
    await page.locator("#tre").tap();
    await aspetta(page, 600);
    assert.equal(await dove(page), "m");
    if (cima) assert.equal(await page.locator("#m").evaluate((m) => m.offsetTop), cima);
    const posto = await page.locator(VIVO).evaluate((t) => { const r = t.getBoundingClientRect(); return [r.top, r.bottom]; });
    assert.ok(posto[0] >= 0 && posto[1] <= altezza, `tutto sullo schermo, ${altezza}: ${posto}`);
    // il foglio scorso fino in fondo: l'ultima voce si tocca in tutta la sua larghezza, e ↶ pure
    const coperta = await page.locator("#m").evaluate((m) => {
      m.scrollTop = m.scrollHeight;
      const v = [...m.querySelectorAll(".menu-v")].at(-1), r = v.getBoundingClientRect();
      return [0.25, 0.5, 0.75].filter((q) => document.elementFromPoint(r.x + r.width * q, r.y + r.height / 2) !== v);
    });
    assert.deepEqual(coperta, [], `${larghezza}×${altezza}`);
    assert.equal(await siTocca(page), true);
    const conAvviso = await sotto();
    await page.evaluate(() => document.querySelector(".toast:not(.cam-fermo)").remove());
    if (sta) assert.equal(conAvviso, await sotto(), "se sta sopra, il foglio non cambia");
    else assert.ok(parseFloat(await sotto()) < parseFloat(conAvviso), "via l'avviso, via lo spazio");
    await chiudi(r);
  }
});

for (const conMoveBefore of [true, false]) {
  test(`entrare e uscire da una finestra ${conMoveBefore ? "" : "senza moveBefore "}non lo allunga e non lo fa rientrare`, async () => {
    const contesto = await amb.browser.newContext(misure(1440));
    if (!conMoveBefore) await contesto.addInitScript(() => { delete Element.prototype.moveBefore; });
    const page = await contesto.newPage();
    await page.goto(amb.url(PAGINA));
    await accorcia(page, 2000);
    await page.addStyleTag({ content: ":root{--durata-foglio:400ms}" }); // un'entrata che rinasce deve farsi vedere
    await finestra(page);
    await page.evaluate(() => { window.t = avviso("Indirizzo copiato"); });
    await aspetta(page, 600);
    for (let i = 0; i < 4; i++) {
      const prima = await page.evaluate(() => t.getAnimations().find((a) => !a.animationName).currentTime);
      // con l'impaginazione forzata dopo la chiusura, il caso peggiore
      await page.evaluate((apre) => { const f = document.getElementById("f"); if (apre) f.showModal(); else { f.close(); void f.offsetHeight; } }, i % 2 === 0);
      await aspetta(page, 100);
      const dopo = await page.evaluate(() => ({ orologio: t.getAnimations().find((a) => !a.animationName).currentTime, entrata: t.getAnimations().filter((a) => a.animationName).length, opaco: getComputedStyle(t).opacity }));
      assert.ok(dopo.orologio >= prima + 80, `l'orologio è ripartito: ${prima} poi ${dopo.orologio}`);
      assert.deepEqual([dopo.entrata, dopo.opaco], [0, "1"]);
    }
    await aspetta(page, 1100);
    assert.equal(await quanti(page), 0);
    await contesto.close();
  });
}

// la pagina scritta dal server: il suo avviso c'è già
async function dalServer(opzioni, durate) {
  const contesto = await amb.browser.newContext(opzioni);
  const page = await contesto.newPage();
  const url = amb.url("server");
  const stile = durate ? `<style>:root{--durata-avviso:${durate}ms;--durata-avviso-azione:${durate}ms}</style>` : "";
  await page.route(url + "*", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="it"><head><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="pindot/tema.css"><link rel="stylesheet" href="pindot/pindot.css">${stile}<script src="pindot/pindot.js" defer></script><title>Server</title></head><body><main>Pagina</main>
<div class="toast" role="status"><span>Spesa eliminata</span><form method="get" action="server"><button class="btn ib" aria-label="Annulla" name="disfa" value="1"><svg class="ic ic-media" aria-hidden="true"><use href="pindot/icone.svg#undo-2"/></svg></button></form></div></body></html>` }));
  await page.goto(url);
  return { page, contesto };
}

test("dal server senza script: stesso posto e aspetto, si ferma col fuoco e col mouse, sparisce da sé", async () => {
  const { page, contesto } = await dalServer(misure(1440, { javaScriptEnabled: false }), 2000); // lungo: il mouse deve arrivarci prima che se ne vada
  const t = page.locator(".toast");
  await aspetta(page, 450);
  const s = await t.evaluate((t) => { const r = t.getBoundingClientRect(), c = getComputedStyle(t); return [c.position, Math.round(r.x + r.width / 2), Math.round(innerHeight - r.bottom), c.visibility]; });
  assert.deepEqual(s, ["fixed", 720, 24, "visible"]);
  await t.locator("button").focus();
  await aspetta(page, 2300);
  assert.equal(await t.evaluate((t) => getComputedStyle(t).visibility), "visible", "col fuoco dentro");
  await page.evaluate(() => document.activeElement.blur());
  await t.locator("span").hover();
  await aspetta(page, 2300);
  assert.equal(await t.evaluate((t) => getComputedStyle(t).visibility), "visible", "col mouse sopra");
  await page.mouse.move(5, 5);
  await aspetta(page, 2300);
  assert.equal(await t.evaluate((t) => getComputedStyle(t).visibility), "hidden");
  await contesto.close();
});

test("dal server senza script col movimento ridotto: solo dissolvenze, e sparisce lo stesso", async () => {
  const { page, contesto } = await dalServer(misure(1440, { javaScriptEnabled: false, reducedMotion: "reduce" }), 600);
  const t = page.locator(".toast");
  assert.deepEqual(await t.evaluate((t) => [getComputedStyle(t).animationName, getComputedStyle(t).animationDelay]), ["appare, toast-spegne", "0s, 0.6s"]);
  await aspetta(page, 1100);
  assert.deepEqual(await t.evaluate((t) => [getComputedStyle(t).visibility, getComputedStyle(t).transform]), ["hidden", "none"]);
  await contesto.close();
});

test("dal server con lo script: detto una volta sola, stessa durata, e il modulo parte", async () => {
  let r = await dalServer(misure(1440), 500);
  await aspetta(r.page, 300);
  assert.equal(await r.page.locator(".toast").getAttribute("role"), null);
  assert.deepEqual(await r.page.evaluate(() => [...document.querySelectorAll("[aria-live],[role=status]")].map((e) => e.textContent)), ["Spesa eliminata"]);
  await aspetta(r.page, 700);
  assert.equal(await r.page.locator(".toast").count(), 0);
  await r.contesto.close();

  r = await dalServer(misure(1440));
  // il modulo parte lo stesso, e intanto l'avviso non si vede più
  await r.page.evaluate(() => addEventListener("pagehide", () => sessionStorage.setItem("nascosto", document.querySelector(".toast").hidden)));
  await Promise.all([r.page.waitForURL(/disfa=1/), r.page.locator(".toast button").click()]);
  assert.equal(await r.page.evaluate(() => sessionStorage.getItem("nascosto")), "true");
  await r.contesto.close();
});

test("anche quello arrivato dopo nella pagina viene preso in carico, e prende il posto del vecchio", async () => {
  const r = await pagina(1440, {}, [300]);
  await r.page.evaluate(() => { avviso("vecchio"); });
  await r.page.evaluate(() => document.querySelector("main").insertAdjacentHTML("beforeend", '<div><div class="toast" role="status"><span>nuovo</span></div></div>'));
  await aspetta(r.page, 50);
  assert.deepEqual(await r.page.locator(VIVO).allTextContents(), ["nuovo"]);
  await aspetta(r.page, 700);
  assert.equal(await quanti(r.page), 0);
  await chiudi(r);
});

test("tinte: sopra il velo bianco, testo almeno 4,5:1 anche con del nero dietro", async () => {
  const r = await pagina();
  const bassi = await r.page.evaluate(() => {
    const n = (s) => s.match(/-?[\d.]+/g).map(Number);
    const colore = (s) => s.startsWith("color(") ? n(s).map((v, i) => (i < 3 ? v * 255 : v)) : n(s);
    const sopra = (c, sotto) => [0, 1, 2].map((i) => c[i] * (c[3] ?? 1) + sotto[i] * (1 - (c[3] ?? 1)));
    const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((s, k, i) => { const v = c[i] / 255; return s + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
    return ["rosa", "arancio", "giallo", "verde", "acqua", "azzurro", "viola"].map((nome) => {
      const t = avviso("Testo");
      t.classList.add("tinta-" + nome);
      const s = getComputedStyle(t);
      const vetro = colore(s.backgroundImage.match(/rgba?\([^)]+\)/)[0]);
      const rapporti = [[0, 0, 0], [255, 255, 255]].map((dietro) => {
        const fondo = sopra(vetro, sopra(colore(s.backgroundColor), dietro));
        const [a, b] = [luce(colore(s.color)), luce(fondo)];
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      return { nome, velo: colore(s.backgroundColor)[3], minimo: Math.min(...rapporti) };
    }).filter((x) => x.minimo < 4.5 || !(x.velo > 0.9));
  });
  assert.deepEqual(bassi, []);
  await chiudi(r);
});

test("trasparenza ridotta: pieno; colori forzati: contorno; movimento ridotto: solo dissolvenze", async () => {
  let r = await pagina();
  const cdp = await r.contesto.newCDPSession(r.page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  const pieno = await r.page.evaluate(() => {
    const t = avviso("Testo");
    t.classList.add("tinta-verde");
    const s = getComputedStyle(t);
    return [s.backdropFilter, s.backgroundColor, /rgba/.test(s.backgroundImage)];
  });
  assert.deepEqual(pieno, ["none", "rgb(255, 255, 255)", false]);
  await chiudi(r);

  r = await pagina(1440, { forcedColors: "active" });
  const forzati = await r.page.evaluate(() => {
    const t = avviso("Testo", () => {});
    t.classList.add("tinta-verde");
    return [getComputedStyle(t).borderTopWidth, getComputedStyle(t).backgroundImage, getComputedStyle(t.querySelector("button")).borderTopWidth];
  });
  assert.deepEqual(forzati, ["1px", "none", "1px"]);
  await chiudi(r);

  for (const reducedMotion of ["reduce", "no-preference"]) {
    r = await pagina(1440, { reducedMotion });
    const mosse = await r.page.evaluate(() => avviso("Testo").getAnimations().flatMap((a) => a.effect.getKeyframes().flatMap(Object.keys)).includes("transform"));
    assert.equal(mosse, reducedMotion === "no-preference", reducedMotion);
    await chiudi(r);
  }
});

test("gli esempi fanno comparire ogni tipo, e le versioni ferme non sono fisse", async () => {
  const r = await pagina(390);
  const { page } = r;
  for (const chiave of await page.evaluate(() => [...new Set([...document.querySelectorAll("main [data-esempio]")].map((b) => b.dataset.esempio))])) {
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    await page.locator(`main [data-esempio=${chiave}]`).tap();
    await aspetta(page, 100);
    if (chiave !== "finestra") assert.equal(await quanti(page), 1, chiave);
    else assert.equal(await page.evaluate(() => document.getElementById("cam-finestra").open), true);
  }
  assert.equal(await page.evaluate(() => [...document.querySelectorAll(".cam-fermo")].filter((t) => getComputedStyle(t).position !== "static" || getComputedStyle(t).zIndex !== "auto" || t.getAnimations().length).length), 0);
  await chiudi(r);
});

// un avviso che non va coperto
test("data-resta nascosto all'invio del suo modulo: gli avvisi nuovi passano", async () => {
  const r = await pagina(1440);
  await r.page.evaluate(() => {
    document.addEventListener("submit", (e) => e.preventDefault()); // l'app riprova con fetch
    document.body.insertAdjacentHTML("beforeend", '<div class="toast" role="status" data-resta><span>Senza rete</span><form><button class="btn">Riprova</button></form></div>');
  });
  await aspetta(r.page, 100);
  await r.page.locator(`${VIVO} button`).click();
  await r.page.evaluate(() => avviso("Salvato"));
  assert.deepEqual(await r.page.locator(VIVO).allTextContents(), ["Salvato"]);
  await chiudi(r);
});

test("data-resta: finché è a schermo gli avvisi nuovi, da script o dal server, non prendono il suo posto", async () => {
  const r = await pagina(1440);
  const testi = () => r.page.locator(VIVO).allTextContents();
  const server = () => r.page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div class="toast" role="status"><span>Dal server</span></div>'));
  await r.page.evaluate(() => { window.primo = avviso("Sessione scaduta", null, "Entra", "#entra"); primo.setAttribute("data-resta", ""); avviso("Salvato"); });
  await server();
  await aspetta(r.page, 300);
  assert.deepEqual(await testi(), ["Sessione scadutaEntra"]);
  assert.equal(await r.page.locator('[aria-live="polite"]').textContent(), "Sessione scaduta");
  await r.page.evaluate(() => { primo.remove(); avviso("Salvato"); }); // nello stesso giro
  assert.deepEqual(await testi(), ["Salvato"]);
  await r.page.evaluate(() => { window.primo = avviso("Sessione scaduta"); primo.setAttribute("data-resta", ""); });
  await r.page.evaluate(() => primo.remove());
  await server();
  await aspetta(r.page, 100);
  assert.deepEqual(await testi(), ["Dal server"]);
  // e coi suoi tempi
  await accorcia(r.page, 400);
  await r.page.evaluate(() => { avviso("Resta").setAttribute("data-resta", ""); });
  await aspetta(r.page, 700);
  assert.deepEqual(await testi(), []);
  await r.page.evaluate(() => avviso("Dopo"));
  assert.deepEqual(await testi(), ["Dopo"]);
  await chiudi(r);
});

test("sotto i 760 l'avviso sta sopra il pannello che galleggia, anche se il pannello compare o cresce dopo", async () => {
  for (const comandi of [true, false]) {
    const r = await pagina(390);
    const { page } = r;
    await accorcia(page, 60000);
    await page.evaluate((comandi) => {
      document.body.innerHTML = `${comandi ? '<header class="bar"><div class="bar-l"><h1 class="bar-title">Foto</h1></div><div class="acts"><button type="button" class="btn pri">Scegli</button></div></header>' : ""}<main><p>Testo</p></main>
        <aside class="pannello galleggia" hidden><p>Foto scelta</p><button type="button" class="btn" id="ultimo">Elimina</button></aside>`;
      avviso("Foto tolta", () => {});
    }, comandi);
    await aspetta(page, 250);
    const basso = () => page.locator(VIVO).evaluate((t) => t.getBoundingClientRect().bottom);
    const cima = () => page.locator(".pannello").evaluate((p) => p.getBoundingClientRect().top);
    const libero = () => page.evaluate(() => { const q = ultimo.getBoundingClientRect(); return document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.id; });
    const riposo = await basso();
    const sopra = async (quando) => {
      await aspetta(page, 100);
      const d = await cima() - await basso();
      assert.ok(d >= 7 && d <= 9, `${comandi} ${quando}: ${d}`);
      assert.equal(await libero(), "ultimo", quando);
    };
    await page.locator(".pannello").evaluate((p) => { p.hidden = false; });
    await sopra("comparso");
    await page.locator(".pannello").evaluate((p) => p.insertAdjacentHTML("afterbegin", "<p>Riga</p><p>Riga</p><p>Riga</p>"));
    await sopra("cresciuto");
    // una sezione che si apre a poco a poco: conta l'altezza finale
    await page.locator(".pannello").evaluate((p) => {
      p.insertAdjacentHTML("afterbegin", '<details class="sezione piana"><summary>Dettagli</summary><p>Riga</p><p>Riga</p></details>');
    });
    await sopra("con una sezione");
    const prima = await cima();
    await page.locator(".pannello summary").click();
    await aspetta(page, 600);
    assert.ok(await cima() < prima - 20, "la sezione alza il pannello");
    await sopra("sezione aperta");
    await page.locator(".pannello").evaluate((p) => { p.hidden = true; });
    await aspetta(page, 100);
    assert.ok(Math.abs(await basso() - riposo) < 1, "sparito il pannello, torna in basso");
    // da 760 in su resta in basso
    await page.setViewportSize({ width: 1000, height: 844 });
    await page.locator(".pannello").evaluate((p) => { p.hidden = false; });
    await aspetta(page, 100);
    assert.ok(844 - await basso() < 100, "largo: in basso");
    await chiudi(r);
  }
});
