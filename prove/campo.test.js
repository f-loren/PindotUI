// Il campo: etichette e messaggi legati, misure, area di testo, unità, soli spazi, elenco degli errori.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/campo.html";
const SERVER = "prove/pagine/campo.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const BANCO = `
  <form id="f" class="modulo" data-errori>
    <div class="fld"><label class="fld-l" for="nome">Nome (facoltativo)</label><input class="inp" id="nome" name="nome" required></div>
    <div class="fld"><label class="fld-l" for="email">Email</label><input class="inp" id="email" name="email" type="email" aria-describedby="aiuto" data-errore="Scrivi l’email per intero."><span class="hint" id="aiuto">Per la ricevuta.</span></div>
    <div class="fld"><label class="fld-l" for="note">Note</label><textarea class="inp" id="note" name="note" required data-vuoto="<b>Scrivi</b> due righe."></textarea></div>
    <div class="fld"><label class="fld-l" for="quota">Quota</label><select class="inp" id="quota" name="quota" required><option value="">Scegli…</option><option>Ridotta</option></select></div>
    <fieldset class="fld"><legend class="fld-l">Turno</legend><div class="choice">
      <label><input type="radio" name="turno" required><span>Mattina</span></label>
      <label><input type="radio" name="turno" required><span>Sera</span></label></div></fieldset>
    <div class="fld"><div class="chips"><label><input type="checkbox" name="regole" required><span>Accetto il regolamento</span></label></div></div>
    <button type="submit" class="btn pri" id="salva">Salva</button>
    <button type="reset" class="btn" id="azzera">Azzera</button>
  </form>`;

async function banco(html = BANCO, opzioni = misure(1440)) {
  const r = await apri(amb.browser, amb.url(PAGINA), opzioni);
  await r.page.evaluate((html) => {
    document.querySelector("main").innerHTML = html;
    window.invii = 0;
    document.addEventListener("submit", (e) => { e.preventDefault(); window.invii++; });
  }, html);
  return r;
}
// pindot.js guarda i campi corretti un istante dopo l'evento: prima di leggere si lascia passare quel giro
const poi = async (page, leggi) => { await page.evaluate(() => new Promise((ok) => setTimeout(ok))); return page.evaluate(leggi); };
const elenco = (page) => poi(page, () => [...document.querySelectorAll(".err.blocco a")].map((a) => a.textContent));
const righe = (page) => poi(page, () => [...document.querySelectorAll(".err:not(.blocco)")].map((r) => r.textContent));
const spedisci = async (page) => { await page.locator("#salva").click(); await page.waitForTimeout(80); };
const valido = (page, sel) => page.locator(sel).evaluate((e) => [e.validity.valid, e.validationMessage]);

test("nel campionario ogni campo ha l'etichetta e ogni messaggio è legato al suo campo", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390));
  const male = await page.evaluate(() => {
    const out = [];
    for (const c of document.querySelectorAll("main input, main select, main textarea")) if (!c.labels.length) out.push(`senza etichetta: ${c.id}`);
    const citati = new Set([...document.querySelectorAll("[aria-describedby]")].flatMap((e) => e.getAttribute("aria-describedby").split(" ")));
    for (const m of document.querySelectorAll("main .fld .hint, main .fld .err")) if (!citati.has(m.id)) out.push(`messaggio non legato: ${m.textContent}`);
    for (const c of document.querySelectorAll("main .inp[aria-invalid=true]")) {
      const r = c.getAttribute("aria-describedby").split(" ").map((i) => document.getElementById(i)).find((e) => e.matches(".err"));
      if (r?.querySelector(".sr")?.textContent !== "Errore: ") out.push(`manca «Errore:»: ${c.id}`);
    }
    return out;
  });
  assert.deepEqual(male, []);
  await contesto.close();
});

test("corpo 18 e altezza 44, anche la data vuota; «(facoltativo)» in grigio", async () => {
  for (const larghezza of [360, 390, 1440]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(larghezza));
    const m = await page.evaluate(() => [...document.querySelectorAll("main input.inp, main select.inp:not(.nudo)")].map((e) => [e.id, e.offsetHeight, getComputedStyle(e).fontSize, e.offsetWidth > 100]));
    assert.ok(m.length > 10);
    for (const [id, ...resto] of m) assert.deepEqual(resto, [44, "18px", true], `${id} a ${larghezza}`);
    assert.ok(await page.locator("#a-note").evaluate((e) => e.offsetHeight) >= 96);
    assert.equal(await page.locator("label[for=f-email]").evaluate((e) => getComputedStyle(e).color), "rgb(69, 68, 63)");
    await contesto.close();
  }
});

test("l'area di testo cresce, si ferma a mezzo schermo e poi scorre", async () => {
  const { page, contesto } = await banco(BANCO, misure(390));
  const alta = () => page.locator("#note").evaluate((e) => [e.offsetHeight, e.scrollHeight > e.clientHeight]);
  assert.deepEqual(await alta(), [96, false]);
  await page.locator("#note").fill("riga\n".repeat(6));
  const [media, scorre] = await alta();
  assert.ok(media > 150 && !scorre, `${media}`);
  await page.locator("#note").fill("riga\n".repeat(60));
  assert.deepEqual(await alta(), [422, true]);
  await contesto.close();
});

test("la tendina tiene la freccia anche con l'errore; in colori forzati torna quella di sistema", async () => {
  for (const [forzati, atteso] of [["none", [true, "none"]], ["active", [false, "auto"]]]) {
    const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440, { forcedColors: forzati }));
    for (const sel of ["#l-quota", "#l-turno"]) {
      const s = await page.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundImage.startsWith("url("), s.appearance]; });
      assert.deepEqual(s, atteso, `${sel} ${forzati}`);
    }
    await contesto.close();
  }
});

test("unità: un tocco porta il cursore nel campo, si legge una volta, il numero lungo non ci finisce sotto", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(360));
  await page.locator(".fld-u>label[for=u-quota]").tap();
  assert.equal(await page.evaluate(() => document.activeElement.id), "u-quota");
  // il nome del campo: l'etichetta e l'unità, una volta ciascuna, senza altra descrizione
  const cdp = await contesto.newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const quota = nodes.filter((n) => n.role?.value === "textbox" && n.name?.value.startsWith("Quota"));
  assert.equal(quota[0].name.value, "Quota €");
  assert.equal(quota[0].description?.value ?? "", "");
  const [campo, unita] = await page.locator("#u-fondo").evaluate((e) => [e.getBoundingClientRect().right, e.nextElementSibling.getBoundingClientRect().left]);
  assert.ok(campo <= unita + 0.5, `${campo} sopra ${unita}`);
  await contesto.close();
});

test("unità: l'anello del fuoco gira attorno a campo e unità", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  await page.locator("#u-km").focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const s = await page.locator("#u-km").evaluate((e) => [getComputedStyle(e).outlineStyle, getComputedStyle(e.parentElement).outlineStyle, getComputedStyle(e.parentElement).outlineWidth]);
  assert.deepEqual(s, ["none", "solid", "3px"]);
  await contesto.close();
});

test("soli spazi: non vale come compilato, anche per valori iniziali, campi nati dopo e dopo reset()", async () => {
  const { page, contesto } = await banco(`<form id="f">
    <input id="a" required value="   "><textarea id="b" required data-vuoto="Scrivi qualcosa."></textarea>
    <input id="c" value="   "><input id="d" type="search" required value="piena"><button type="submit" id="salva">Salva</button></form>`);
  assert.deepEqual(await valido(page, "#a"), [false, "Compila questo campo: gli spazi non bastano."]);
  assert.equal((await valido(page, "#c"))[0], true, "non obbligatorio");
  await page.locator("#b").fill(" \n ");
  assert.deepEqual(await valido(page, "#b"), [false, "Scrivi qualcosa."]);
  await page.locator("#b").fill(" x ");
  assert.equal((await valido(page, "#b"))[0], true);

  await page.evaluate(() => document.getElementById("f").insertAdjacentHTML("beforeend", '<div><input id="nato" required value="  "></div>'));
  assert.equal((await valido(page, "#nato"))[0], false, "nato dopo");

  await page.locator("#a").fill("Anna");
  assert.equal((await valido(page, "#a"))[0], true);
  await page.evaluate(() => document.getElementById("f").reset());
  await page.waitForTimeout(20);
  assert.equal((await valido(page, "#a"))[0], false, "dopo reset torna il valore di soli spazi");
  assert.equal((await valido(page, "#d"))[0], true);

  // un valore scritto da uno script si controlla al momento dell'invio
  await page.evaluate(() => { for (const id of ["a", "b", "nato"]) document.getElementById(id).value = "x"; document.getElementById("a").dispatchEvent(new Event("input")); document.getElementById("d").value = "   "; });
  await page.locator("#salva").click();
  assert.equal(await page.evaluate(() => window.invii), 0);
  await contesto.close();
});

test("soli spazi: il messaggio dell'app non si cancella", async () => {
  const { page, contesto } = await banco(`<input id="a" required aria-label="Nome">`);
  await page.locator("#a").evaluate((e) => e.setCustomValidity("Nome già usato."));
  for (const v of ["   ", "Anna"]) {
    await page.locator("#a").fill(v);
    assert.deepEqual(await valido(page, "#a"), [false, "Nome già usato."], v);
  }
  await contesto.close();
});

test("elenco degli errori: al posto dei fumetti, col fuoco, e lo stesso testo accanto a ogni campo", async () => {
  const { page, contesto } = await banco();
  await page.locator("#nome").fill("  ");
  await page.locator("#email").fill("anna@");
  await spedisci(page);
  const attesi = ["Compila «Nome».", "Scrivi l’email per intero.", "<b>Scrivi</b> due righe.", "Scegli una voce in «Quota».", "Scegli una voce in «Turno».", "Spunta «Accetto il regolamento»."];
  assert.equal(await page.evaluate(() => window.invii), 0);
  assert.deepEqual(await elenco(page), attesi);
  assert.deepEqual(await righe(page), attesi.map((t) => `Errore: ${t}`));
  assert.equal(await page.locator(".err b").count(), 0, "il testo non è HTML");
  assert.equal(await page.evaluate(() => document.activeElement.className), "err blocco");
  assert.equal(await page.evaluate(() => document.querySelector("#f").firstElementChild.className), "err blocco");
  // legati: ogni collegamento porta a un campo non valido che cita la riga con lo stesso testo
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".err.blocco a")].filter((a) => {
    const c = document.querySelector(a.getAttribute("href"));
    const r = c.getAttribute("aria-describedby")?.split(" ").map((i) => document.getElementById(i)).find((e) => e?.matches(".err"));
    return c.getAttribute("aria-invalid") !== "true" || r?.textContent !== `Errore: ${a.textContent}`;
  }).length), 0);
  assert.match(await page.locator("#email").getAttribute("aria-describedby"), /^aiuto \S+$/, "il suggerimento resta");

  await spedisci(page);
  await spedisci(page);
  assert.equal(await page.locator(".err.blocco").count(), 1);
  assert.deepEqual(await elenco(page), attesi, "invii ripetuti: niente doppioni");
  assert.equal((await righe(page)).length, attesi.length);
  await contesto.close();
});

test("elenco degli errori: un campo corretto perde il suo, e alla fine il modulo parte", async () => {
  const { page, contesto } = await banco();
  await spedisci(page);
  assert.equal((await elenco(page)).length, 5, "l'email vuota è facoltativa");
  await page.locator("#nome").fill("   ");
  assert.equal((await elenco(page)).length, 5, "soli spazi non correggono");
  await page.locator("#nome").fill("Anna");
  await page.getByRole("radio", { name: "Sera" }).check();
  assert.deepEqual(await elenco(page), ["<b>Scrivi</b> due righe.", "Scegli una voce in «Quota».", "Spunta «Accetto il regolamento»."]);
  assert.equal(await page.locator("#f [aria-invalid]").count(), 3);
  assert.equal(await page.locator("#nome").getAttribute("aria-describedby"), null);
  await page.locator("#note").fill("due righe");
  await page.locator("#quota").selectOption("Ridotta");
  await page.getByRole("checkbox", { name: "Accetto il regolamento" }).check();
  assert.deepEqual(await resti(page), [0, 0]);
  await spedisci(page);
  assert.equal(await page.evaluate(() => window.invii), 1);
  await contesto.close();
});

test("elenco degli errori: reset() lo toglie; il titolo si cambia; senza data-errori restano i fumetti", async () => {
  const { page, contesto } = await banco();
  await page.locator("#f").evaluate((f) => f.setAttribute("data-errori", "Mancano dei dati"));
  await spedisci(page);
  assert.equal(await page.locator(".err.blocco strong").textContent(), "Mancano dei dati");
  await page.locator("#azzera").click();
  assert.equal(await page.locator(".err").count(), 0);
  assert.equal(await page.locator("#f [aria-invalid]").count(), 0);

  await page.locator("#f").evaluate((f) => { f.removeAttribute("data-errori"); document.addEventListener("invalid", (e) => { window.fumetto = !e.defaultPrevented; }, true); });
  await spedisci(page);
  assert.equal(await page.locator(".err").count(), 0);
  assert.equal(await page.evaluate(() => window.fumetto), true);
  await contesto.close();
});

test("elenco scritto dal server: ha il fuoco al caricamento, con e senza script", async () => {
  for (const javaScriptEnabled of [true, false]) {
    const { page, contesto, errori } = await apri(amb.browser, amb.url(SERVER), misure(390, { javaScriptEnabled }));
    assert.deepEqual(errori, []);
    await page.waitForFunction(() => document.activeElement.classList.contains("blocco"));
    await contesto.close();
  }
});

// il campo ha il fuoco, e la sua etichetta sta nella finestra, sotto la barra
const inVista = (page, etichetta) => page.evaluate((etichetta) => {
  const l = document.querySelector(etichetta).getBoundingClientRect();
  return { sotto: l.top >= document.getElementById("barra").getBoundingClientRect().bottom, dentro: l.bottom <= innerHeight, fuoco: document.activeElement.id || document.activeElement.name };
}, etichetta);

test("dall'elenco al campo: fuoco ed etichetta in vista, anche per scelte e chips", async () => {
  for (const [larghezza, hash] of [[390, ""], [1440, "#grande"]]) {
    const { page, contesto } = await apri(amb.browser, amb.url(SERVER + hash), misure(larghezza));
    for (const [testo, etichetta, fuoco] of [["Scrivi il nome.", "label[for=nome]", "nome"], ["Scegli un turno.", "fieldset:has(#turno-mattina) legend", "turno-mattina"], ["Scegli un giorno.", "#giorni legend", "giorni"]]) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.getByRole("link", { name: testo }).click();
      assert.deepEqual(await inVista(page, etichetta), { sotto: true, dentro: true, fuoco }, `${testo} a ${larghezza}`);
    }
    assert.equal(await page.evaluate(() => location.hash), hash, "nessun passo in più nella cronologia");
    await contesto.close();
  }
});

test("dall'elenco al campo senza script: il browser porta il fuoco e l'etichetta si vede", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(SERVER), misure(390, { javaScriptEnabled: false }));
  for (const [testo, etichetta, fuoco] of [["Scrivi il nome.", "label[for=nome]", "nome"], ["Scegli un turno.", "fieldset:has(#turno-mattina) legend", "turno-mattina"]]) {
    await page.getByRole("link", { name: testo }).click();
    await page.waitForTimeout(100);
    assert.deepEqual(await inVista(page, etichetta), { sotto: true, dentro: true, fuoco }, testo);
  }
  await contesto.close();
});

// ---------- casi particolari ----------
const campo = (id, altro = "") => `<div class="fld"><label class="fld-l" for="${id}">${id}</label><input class="inp" id="${id}" name="${id}" ${altro}></div>`;
const modulo = (dentro, attributi = "data-errori") => `<form id="f" class="modulo" ${attributi}>${dentro}<button type="submit" class="btn pri" id="salva">Salva</button></form>`;
const resti = (page) => poi(page, () => [document.querySelectorAll(".err").length, document.querySelectorAll("#f [aria-invalid]").length]);
const invii = (page) => page.evaluate(() => window.invii);

test("il pulsante non scappa da sotto il dito se l'app valida il campo da sé (in input o in change)", async () => {
  for (const evento of ["input", "change"]) {
    for (const larghezza of [1440, 390]) {
      const { page, contesto } = await banco(modulo(campo("codice", "required")), misure(larghezza));
      await page.locator("#codice").evaluate((e, evento) => {
        const controlla = () => e.setCustomValidity(e.value === "giusto" ? "" : "Codice sbagliato.");
        e.addEventListener(evento, controlla);
        controlla();
      }, evento);
      const premi = () => larghezza < 760 ? page.locator("#salva").tap() : page.locator("#salva").click();
      await page.locator("#codice").fill("no");
      await premi();
      await page.locator(".err.blocco").waitFor();
      await page.locator("#codice").fill("giusto");
      if (evento === "input") assert.deepEqual(await resti(page), [0, 0], "l'errore se ne va mentre si scrive");
      await premi();
      await page.waitForTimeout(50);
      assert.deepEqual([await invii(page), await resti(page)], [1, [0, 0]], `${evento} a ${larghezza}`);
      await contesto.close();
    }
  }
});

test("a invio riuscito non resta niente di «non è stato inviato»", async () => {
  const casi = {
    "messaggio sul secondo campo, corretto il primo": [campo("uno") + campo("due"), () => {
      const [a, b] = [document.getElementById("uno"), document.getElementById("due")];
      const uguali = () => b.setCustomValidity(a.value === b.value ? "" : "Non sono uguali.");
      a.value = "x"; uguali(); a.addEventListener("input", uguali);
    }, (page) => page.locator("#uno").fill("")],
    "valore scritto da uno script": [campo("uno", "required"), null, (page) => page.evaluate(() => { document.getElementById("uno").value = "x"; })],
    "campo spento": [campo("uno", "required"), null, (page) => page.evaluate(() => { document.getElementById("uno").disabled = true; })],
    "campo tolto": [`<div id="via">${campo("uno", "required")}</div>`, null, (page) => page.evaluate(() => document.getElementById("via").remove())],
    "salva bozza": [campo("uno", "required") + `<button type="submit" formnovalidate id="bozza">Salva bozza</button>`, null, null, "#bozza"],
  };
  for (const [caso, [html, prepara, correggi, pulsante = "#salva"]] of Object.entries(casi)) {
    const { page, contesto } = await banco(modulo(html));
    if (prepara) await page.evaluate(prepara);
    await spedisci(page);
    assert.equal(await invii(page), 0, caso);
    assert.equal(await page.locator(".err.blocco").count(), 1, caso);
    if (correggi) await correggi(page);
    await page.locator(pulsante).click();
    await page.waitForTimeout(50);
    assert.deepEqual([await invii(page), await resti(page)], [1, [0, 0]], caso);
    await contesto.close();
  }
});

test("un campo name=\"id\" non toglie il nome all'elenco", async () => {
  const { page, contesto } = await banco(modulo(`<input type="hidden" name="id" value="7">` + campo("nome", "required"), "data-errori"));
  await spedisci(page);
  assert.equal(await page.getByRole("group", { name: "Il modulo non è stato inviato" }).count(), 1);
  await contesto.close();
});

test("un reset annullato dall'app lascia gli errori", async () => {
  const { page, contesto } = await banco();
  await page.locator("#f").evaluate((f) => f.addEventListener("reset", (e) => e.preventDefault()));
  await spedisci(page);
  const prima = await resti(page);
  await page.locator("#azzera").click();
  assert.deepEqual(await resti(page), prima);
  assert.equal((await elenco(page)).length, 5);
  await contesto.close();
});

test("un fieldset con una riga comune e più campi di testo: ognuno ha il suo errore", async () => {
  const { page, contesto } = await banco(modulo(`<fieldset class="fld" aria-describedby="e"><legend class="fld-l">Orario</legend>${campo("dalle", "required")}${campo("alle", "required")}<span class="err" id="e"></span></fieldset>`));
  await spedisci(page);
  const accanto = () => page.evaluate(() => [...document.querySelectorAll("#dalle, #alle")].map((c) => document.getElementById(c.getAttribute("aria-describedby"))?.textContent ?? null));
  assert.deepEqual(await accanto(), ["Errore: Compila «dalle».", "Errore: Compila «alle»."]);
  await page.locator("#dalle").fill("9");
  assert.deepEqual(await accanto(), [null, "Errore: Compila «alle»."]);
  await contesto.close();
});

test("dall'elenco a un gruppo con la prima voce spenta si arriva alla prima accesa", async () => {
  const { page, contesto } = await banco(`<div class="err blocco"><a href="#g">Scegli un turno.</a></div>
    <fieldset class="fld" id="g"><legend class="fld-l">Turno</legend><div class="choice">
      <label><input type="radio" name="t" id="mattina" disabled><span>Mattina</span></label>
      <label><input type="radio" name="t" id="sera"><span>Sera</span></label></div></fieldset>`);
  await page.getByRole("link", { name: "Scegli un turno." }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "sera");
  await contesto.close();
});

test("un id con lo spazio: una riga sola, che poi se ne va", async () => {
  const { page, contesto } = await banco(modulo(`<input class="inp" id="con spazio" aria-label="Attività" required>`));
  for (let i = 0; i < 3; i++) await spedisci(page);
  assert.equal((await righe(page)).length, 1);
  await page.locator("[id='con spazio']").fill("Coro");
  assert.deepEqual(await resti(page), [0, 0]);
  await contesto.close();
});

test("collegamento del server con le lettere codificate: porta al campo e poi se ne va", async () => {
  const { page, contesto } = await banco(modulo(`<div class="err blocco"><ul><li><a href="#citt%C3%A0">Scrivi la città.</a></li></ul></div>` +
    campo("città", `required aria-invalid="true" aria-describedby="riga"`) + `<span class="err" id="riga">Scrivi la città.</span>`));
  await page.getByRole("link", { name: "Scrivi la città." }).click();
  assert.deepEqual(await page.evaluate(() => [document.activeElement.id, location.hash]), ["città", ""]);
  await page.locator("[id='città']").fill("Roma");
  assert.deepEqual(await resti(page), [2, 0], "blocco e riga sono della pagina: restano, vuoti");
  assert.deepEqual(await page.locator(".err").allTextContents(), ["", ""]);
  await contesto.close();
});

const BARRA = (comandi) => `<header class="bar"><div class="bar-nav"><div class="bar-l"><h1 class="bar-title">Soci</h1></div></div><div class="acts">${comandi.map((c) => `<button type="button" class="btn">${c}</button>`).join("")}</div></header>`;
async function conBarra(comandi, campi, viewport) {
  const r = await banco(modulo(Array.from({ length: campi }, (_, i) => campo(`campo${i}`, "required")).join("")), misure(viewport.width, { viewport }));
  await r.page.evaluate((html) => document.body.insertAdjacentHTML("afterbegin", html), BARRA(comandi));
  await r.page.waitForTimeout(50); // le altezze della barra si misurano al fotogramma dopo
  await r.page.locator("#salva").focus();
  await r.page.keyboard.press("Enter");
  await r.page.locator(".err.blocco").waitFor();
  return r;
}

test("schermo basso: dall'elenco il campo non finisce sotto i comandi in basso", async () => {
  for (const [width, height, comandi] of [[320, 256, ["Stampa"]], [320, 256, ["Modifica", "Elimina", "Stampa elenco"]], [360, 344, ["Uno", "Due", "Tre", "Quattro", "Cinque"]]]) {
    const { page, contesto } = await conBarra(comandi, 4, { width, height });
    for (const i of [0, 3]) {
      await page.locator(`.err.blocco a[href="#campo${i}"]`).focus();
      await page.keyboard.press("Enter");
      assert.ok(await page.locator(`#campo${i}`).evaluate((e) => {
        const r = e.getBoundingClientRect();
        return [r.top + 1, r.bottom - 1].every((y) => document.elementFromPoint(r.left + r.width / 2, y) === e);
      }), `campo${i} coperto a ${width}×${height} con ${comandi.length} comandi`);
    }
    await contesto.close();
  }
});

test("elenco più alto dello schermo: all'invio se ne vede l'inizio", async () => {
  for (const [width, height, campi] of [[390, 508, 8], [390, 508, 12], [320, 256, 4]]) {
    const { page, contesto } = await conBarra(["Stampa"], campi, { width, height });
    const [titolo, barra, alto] = await page.evaluate(() => [document.querySelector(".err.blocco strong").getBoundingClientRect(), document.querySelector(".bar").getBoundingClientRect(), innerHeight].map((r) => r.bottom ? [r.top, r.bottom] : r));
    assert.ok(titolo[0] >= barra[1] && titolo[1] <= alto, `${campi} errori a ${width}×${height}: titolo ${titolo}, barra fino a ${barra[1]}`);
    await contesto.close();
  }
});

test("soli spazi scritti da uno script: il clic su Invia li ricontrolla, nei due versi", async () => {
  const { page, contesto } = await banco(`<form id="f"><input id="a" required aria-label="Nome" value="Anna"><button type="submit" id="salva">Salva</button></form>`);
  await page.evaluate(() => { document.getElementById("a").value = "   "; });
  await spedisci(page);
  assert.equal(await invii(page), 0, "i soli spazi non partono");
  await page.evaluate(() => { document.getElementById("a").value = "Anna"; });
  await spedisci(page);
  assert.equal(await invii(page), 1, "il valore corretto parte");
  await contesto.close();
});

test("elenco degli errori: la riga del server si riusa, il messaggio dell'app vale, l'errore sta fuori da label.fld, il gruppo si toglie dall'elenco", async () => {
  const { page, contesto } = await banco(modulo(
    campo("email", `required aria-describedby="del-server"`) + `<span class="err" id="del-server"><span class="sr">Errore: </span>Email già usata.</span>` +
    `<label class="fld"><span class="fld-l">Sigla</span><input class="inp" id="sigla"></label>` +
    `<div class="err blocco"><ul><li><a href="#giorni">Scegli un giorno.</a></li></ul></div>` +
    `<fieldset class="fld" id="giorni"><legend class="fld-l">Giorni</legend><div class="chips"><label><input type="checkbox" id="lun" required><span>Lunedì</span></label></div></fieldset>`));
  await page.locator("#sigla").evaluate((e) => e.setCustomValidity("Sigla già presa."));
  await page.getByRole("link", { name: "Scegli un giorno." }).evaluate((a) => a.closest(".err").insertAdjacentHTML("beforeend", "<a href='#altro'>Altro.</a>"));
  await page.locator("#lun").check();
  await page.locator("#lun").evaluate((e) => e.setAttribute("aria-invalid", "true"));
  await page.locator("#lun").uncheck();
  await page.locator("#lun").check();
  assert.deepEqual(await elenco(page), ["Altro."], "il collegamento al fieldset se ne va col suo campo");
  await spedisci(page);
  assert.ok((await elenco(page)).includes("Sigla già presa."));
  assert.equal(await page.locator("#email").getAttribute("aria-describedby"), "del-server", "niente seconda riga");
  assert.equal((await righe(page)).length, 2);
  assert.equal(await page.locator("label.fld .err").count(), 0, "l'errore non finisce nel nome del campo");
  assert.equal(await page.getByRole("textbox", { name: "Sigla", exact: true }).count(), 1);
  await contesto.close();
});

test("elenco degli errori: campo corretto da uno script, e tutto corretto prima che l'elenco si formi", async () => {
  const { page, contesto } = await banco(modulo(campo("uno", "required") + campo("due", "required")));
  await spedisci(page);
  await page.evaluate(() => { document.getElementById("uno").value = "x"; });
  await spedisci(page);
  assert.deepEqual(await elenco(page), ["Compila «due»."]);
  assert.equal(await page.locator("#uno[aria-invalid]").count(), 0);
  assert.equal((await righe(page)).length, 1);
  await page.evaluate(() => { document.getElementById("f").checkValidity(); document.getElementById("due").value = "y"; });
  await page.waitForTimeout(30);
  assert.equal(await page.locator(".err.blocco").count(), 0);
  await contesto.close();
});

test("soli spazi: si ricontrolla quando cambiano gli attributi value e required", async () => {
  const { page, contesto } = await banco(`<input id="a" aria-label="A" value="   "><input id="b" aria-label="B" required value="x">`);
  await page.locator("#a").evaluate((e) => e.setAttribute("required", ""));
  await page.locator("#b").evaluate((e) => e.setAttribute("value", "  "));
  await page.waitForTimeout(20);
  assert.deepEqual([(await valido(page, "#a"))[0], (await valido(page, "#b"))[0]], [false, false]);
  await contesto.close();
});

test("«Errore:» si cambia: il testo .sr della riga resta, sul modulo data-prefisso", async () => {
  const { page, contesto } = await banco(modulo(
    campo("a", `required aria-describedby="riga"`) + `<span class="err" id="riga"><span class="sr">Attenzione: </span>Scrivi.</span>` + campo("b", "required"),
    `data-errori data-prefisso="Manca qualcosa: "`));
  await spedisci(page);
  assert.deepEqual(await righe(page), ["Attenzione: Compila «a».", "Manca qualcosa: Compila «b»."]);
  await contesto.close();
});

test("gli stati del campo si vedono: errore, spento, sola lettura, anche con l'unità", async () => {
  const { page, contesto } = await banco(modulo(
    campo("normale") + campo("errore", `aria-invalid="true"`) + `<span class="err" id="riga">Sbagliato.</span>` + campo("spento", "disabled") + campo("lettura", "readonly") +
    ["u-normale:", `u-errore:aria-invalid="true"`, "u-spento:disabled", "u-lettura:readonly"].map((v) => { const [id, a] = v.split(":"); return `<div class="fld-u" id="${id}"><input class="inp" aria-label="${id}" ${a}><label>€</label></div>`; }).join("") +
    `<div class="fld-riga" id="riga-comando"><div class="fld-u" id="accanto"><input class="inp" aria-label="Importo"><label>€</label></div><button type="button" class="btn">Aggiungi</button></div>` +
    `<div class="err blocco"><a href="#normale">Scrivi.</a></div>`));
  const stile = (id) => page.locator(`#${id}`).evaluate((e) => { const s = getComputedStyle(e); return { fondo: s.backgroundColor, ombra: s.boxShadow, opaco: s.opacity, angolo: parseFloat(s.borderRadius) }; });
  for (const p of ["", "u-"]) {
    const [n, e, s, l] = await Promise.all(["normale", "errore", "spento", "lettura"].map((x) => stile(p + x)));
    assert.ok(n.angolo > 0 && n.fondo !== "rgba(0, 0, 0, 0)" && n.ombra === "none" && n.opaco === "1", `${p}normale ${JSON.stringify(n)}`);
    assert.ok(e.fondo !== n.fondo && e.ombra.includes("inset") && e.ombra.includes("2px"), `${p}errore ${JSON.stringify(e)}`);
    assert.equal(s.opaco, "0.4", `${p}spento`);
    assert.ok(l.fondo === "rgba(0, 0, 0, 0)" && l.ombra.includes("inset") && l.ombra.includes("1px"), `${p}lettura ${JSON.stringify(l)}`);
  }
  const [errore, rosso] = await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<i id="sonda" style="color:var(--errore)"></i>');
    return ["#riga", "#sonda"].map((s) => getComputedStyle(document.querySelector(s)).color);
  });
  assert.equal(errore, rosso, "l'errore è rosso");
  assert.equal(await page.locator(".err.blocco a").evaluate((e) => getComputedStyle(e).textDecorationLine), "underline");
  const [riga, accanto, comando] = await page.evaluate(() => ["#riga-comando", "#accanto", "#riga-comando .btn"].map((s) => document.querySelector(s).getBoundingClientRect().width));
  assert.ok(accanto + comando > riga - 10, `il campo prende lo spazio che resta: ${accanto} + ${comando} su ${riga}`);
  await contesto.close();
});

// ---------- chi possiede la riga d'errore, e quando un gruppo ha ancora un errore ----------
const accantoA = async (page, id) => { await poi(page, () => {}); return page.locator(`#${id}`).evaluate((e) => (e.getAttribute("aria-describedby") || "").split(" ").map((i) => document.getElementById(i)?.textContent).join("")); };
const alte = (page, sel) => page.locator(sel).evaluate((e) => e.offsetHeight > 0);

test("setCustomValidity dell'app sulla seconda voce radio: l'elenco compare, e resta finché vale", async () => {
  const { page, contesto } = await banco(modulo(`<fieldset class="fld"><legend class="fld-l">Turno</legend><div class="choice">
    <label><input type="radio" name="t" id="mattina" required><span>Mattina</span></label>
    <label><input type="radio" name="t" id="sera"><span>Sera</span></label></div></fieldset>`));
  await page.locator("#sera").evaluate((e) => e.addEventListener("change", () => e.setCustomValidity("Il turno di sera è completo.")));
  await page.locator("#sera").check();
  await spedisci(page);
  assert.equal(await invii(page), 0);
  assert.deepEqual(await elenco(page), ["Il turno di sera è completo."]);
  assert.equal(await accantoA(page, "sera"), "Errore: Il turno di sera è completo.");
  await page.locator("#mattina").check(); // l'app non ha tolto il suo messaggio: il gruppo è ancora in errore
  assert.equal(await accantoA(page, "sera"), "Errore: Il turno di sera è completo.");
  assert.deepEqual(await elenco(page), ["Il turno di sera è completo."]);
  await contesto.close();
});

test("il posto per l'errore scritto dalla pagina resta: si svuota, col suo legame, anche dopo reset", async () => {
  for (const nascosto of ["", "hidden"]) {
    const { page, contesto } = await banco(modulo(campo("nome", `required aria-describedby="e-nome"`) + `<span class="err" id="e-nome" ${nascosto}></span><button type="reset" id="azzera">Azzera</button>`));
    const posto = () => poi(page, () => [document.getElementById("e-nome")?.textContent, document.getElementById("nome").getAttribute("aria-describedby")]);
    await page.locator("#nome").fill("Anna");
    assert.deepEqual(await posto(), ["", "e-nome"], `scrivendo ${nascosto}`);
    await spedisci(page);
    assert.deepEqual(await posto(), ["", "e-nome"], "a invio partito");
    await page.locator("#azzera").click();
    assert.deepEqual(await posto(), ["", "e-nome"], "dopo reset");
    await spedisci(page);
    assert.ok(await alte(page, "#e-nome"), "l'errore si vede, anche se il posto era nascosto");
    await page.locator("#nome").fill("Anna");
    assert.deepEqual(await posto(), ["", "e-nome"], "corretto");
    assert.equal(await alte(page, "#e-nome"), false, "vuoto non occupa spazio");
    await contesto.close();
  }
});

test("la riga del server svuotata tiene la sua parola per il lettore di schermo", async () => {
  const { page, contesto } = await banco(modulo(campo("a", `required aria-describedby="riga"`) + `<span class="err" id="riga"><span class="sr">Attenzione: </span>Scrivi.</span>`));
  await spedisci(page);
  await page.locator("#a").fill("x");
  assert.equal(await accantoA(page, "a"), "");
  await page.locator("#a").fill("");
  await spedisci(page);
  assert.equal(await accantoA(page, "a"), "Attenzione: Compila «a».");
  await contesto.close();
});

test("dall'elenco a un campo dentro un details chiuso: si apre", async () => {
  const { page, contesto } = await banco(modulo(`<details><summary>Altro</summary><details><summary>Ancora</summary>${campo("cod", "required")}</details></details>`));
  await spedisci(page);
  await page.getByRole("link", { name: "Compila «cod»." }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), "cod");
  await contesto.close();
});

test("un errore generale del server resta quando si correggono i campi", async () => {
  const { page, contesto } = await banco(modulo(`<div class="err blocco"><ul><li>Il pagamento è stato rifiutato.</li><li><a href="#nome">Scrivi il nome.</a></li></ul></div>` +
    campo("nome", `required aria-invalid="true"`)));
  await page.locator("#nome").fill("Anna");
  assert.deepEqual(await poi(page, () => [...document.querySelectorAll(".err.blocco li")].map((l) => l.textContent)), ["Il pagamento è stato rifiutato."]);
  await contesto.close();
});

const caselle = (riga, lista, altro = "") => modulo(`${lista}<fieldset class="fld" id="g" aria-describedby="eg"><legend class="fld-l">Consensi</legend><div class="chips">
  <label><input type="checkbox" id="uno" ${altro}><span>Regolamento</span></label>
  <label><input type="checkbox" id="due" ${altro}><span>Privacy</span></label></div><span class="err" id="eg">${riga}</span></fieldset>`);

test("elenco del server che porta alla prima casella: spuntare un'altra lo toglie", async () => {
  const { page, contesto } = await banco(caselle(`<span class="sr">Errore: </span>Scegli un giorno.`, `<div class="err blocco"><ul><li><a href="#uno">Scegli un giorno.</a></li></ul></div>`));
  await page.locator("#due").check();
  assert.deepEqual(await resti(page), [2, 0], "restano i due posti della pagina, vuoti");
  assert.deepEqual(await poi(page, () => [...document.querySelectorAll(".err")].map((e) => e.textContent)), ["", ""]);
  await contesto.close();
});

test("caselle obbligatorie con una riga comune: dice sempre la prima ancora da spuntare", async () => {
  const { page, contesto } = await banco(caselle("", "", "required"));
  const riga = () => poi(page, () => document.getElementById("eg").textContent);
  await page.locator("#due").check();
  assert.equal(await riga(), "", "prima di inviare non si scrive niente");
  await page.locator("#due").uncheck();
  await spedisci(page);
  assert.equal((await elenco(page)).length, 2);
  assert.equal(await riga(), "Errore: Spunta «Regolamento».");
  await page.locator("#uno").check();
  assert.equal(await riga(), "Errore: Spunta «Privacy».");
  assert.deepEqual(await elenco(page), ["Spunta «Privacy»."]);
  assert.deepEqual(await page.locator("#g [aria-invalid]").evaluateAll((c) => c.map((x) => x.id)), ["due"]);
  await page.locator("#due").check();
  assert.equal(await riga(), "");
  assert.equal(await page.locator(".err.blocco").count(), 0);
  await contesto.close();
});

test("un campo che l'app spegne perde il suo errore al nuovo invio, e con reset()", async () => {
  for (const come of ["invio", "reset"]) {
    const { page, contesto } = await banco(modulo(campo("tessera", "required") + campo("nome", "required") + `<button type="reset" id="azzera">Azzera</button>`));
    await spedisci(page);
    await page.locator("#tessera").evaluate((e) => { e.disabled = true; });
    if (come === "invio") {
      await spedisci(page);
      assert.deepEqual(await elenco(page), ["Compila «nome»."]);
    } else await page.locator("#azzera").click();
    assert.equal(await page.locator("#tessera[aria-invalid], #tessera[aria-describedby]").count(), 0, come);
    assert.equal((await righe(page)).length, come === "invio" ? 1 : 0, come);
    await contesto.close();
  }
});

test("blocco e riga tenuti nascosti dalla pagina: con gli errori si vedono", async () => {
  const { page, contesto } = await banco(modulo(`<div class="err blocco" hidden></div>` + campo("nome", `required aria-describedby="e"`) + `<span class="err" id="e" hidden></span>`));
  await spedisci(page);
  assert.ok(await alte(page, ".err.blocco"), "l'elenco si vede");
  assert.ok(await alte(page, "#e"), "la riga si vede");
  assert.equal(await page.evaluate(() => document.activeElement.className), "err blocco");
  await page.locator("#nome").fill("Anna");
  assert.equal(await page.locator(".err.blocco").count(), 1, "il blocco della pagina resta");
  assert.equal(await alte(page, ".err.blocco"), false);
  await contesto.close();
});

// WebKit centra date e ore nel suo foglio di stile: display:block di .inp lo annullava (testo in alto in Safari)
test("date e ore: il testo sta a metà altezza, anche con l'unità", async () => {
  const tipi = ["date", "time", "month", "week", "datetime-local"];
  const html = tipi.map((t) => `<input class="inp" type="${t}"><div class="fld-u"><input class="inp" id="u-${t}" type="${t}"><label for="u-${t}">h</label></div>`).join("");
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await banco(html, misure(larghezza));
    const stili = await page.locator("main input").evaluateAll((l) => l.map((e) => [e.type, getComputedStyle(e).display, getComputedStyle(e).alignItems, e.offsetHeight]));
    assert.deepEqual(stili, tipi.flatMap((t) => [[t, "grid", "center", 44], [t, "grid", "center", 44]]), `${larghezza}`);
    await page.locator("main input").first().evaluate((e) => { e.hidden = true; });
    assert.equal(await page.locator("main input").first().isVisible(), false, "hidden vale ancora");
    await contesto.close();
  }
});

test("window.pindotParole, anche solo in parte, cambia le parole della libreria; gli attributi vincono; il nome resta com'è scritto", async () => {
  const parole = { spazi: "Spaces only.", spunta: "Tick {nome} here", compila: "“{nome}” is missing", controlla: "Check {nome}", facoltativo: "(optional)",
    errore: "Error: ", nonInviato: "Not sent", attesa: "Loading", azioni: "Actions", annulla: "Undo" };
  const html = `<form id="f" data-errori>
    <div class="fld"><label class="fld-l" for="a">Price $& $' (optional)</label><input class="inp" id="a" required></div>
    <div class="fld"><label class="fld-l" for="b">Email</label><input class="inp" id="b" type="email" value="x"></div>
    <div class="fld"><label class="fld-l" for="c">Note</label><input class="inp" id="c" required value="  "></div>
    <div class="fld"><label class="fld-l" for="d">City</label><select class="inp" id="d" required><option value=""></option></select></div>
    <label class="casella"><input type="checkbox" id="e" required><span>Rules</span></label>
    <div class="fld"><label class="fld-l" for="g">Year</label><input class="inp" id="g" required data-vuoto="Scrivi l’anno."></div>
    <button type="submit" class="btn" id="salva" data-attesa="Attendi">Salva</button></form>
    <button type="button" class="btn" id="lento" style="--durata-attesa:1ms">Lento</button>`;
  const { page, contesto, errori } = await apri(amb.browser, amb.url(PAGINA), { ...misure(1440), prima: (c) => c.addInitScript((p) => { window.pindotParole = p; }, parole) });
  await page.evaluate((h) => { document.querySelector("main").innerHTML = h; }, html);
  await page.locator("#salva").click();
  await page.waitForSelector(".err.blocco a");
  assert.equal(await page.locator(".err.blocco strong").textContent(), "Not sent");
  assert.deepEqual(await page.locator(".err.blocco a").allTextContents(),
    ["“Price $& $'” is missing", "Check Email", "“Note” is missing", "Scegli una voce in «City».", "Tick Rules here", "Scrivi l’anno."]);
  assert.equal(await page.locator("#c").evaluate((c) => c.validationMessage), "Spaces only.");
  assert.match(await page.locator("#a ~ .err").textContent(), /^Error: /);
  await page.locator("#lento").evaluate((b) => b.setAttribute("aria-busy", "true"));
  await page.waitForFunction(() => document.querySelector("[aria-live]").textContent === "Loading");
  await page.evaluate(() => { window.avviso("Removed", () => {}); window.menu.apri({ x: 10, y: 10 }, [{ testo: "Open", azione() {} }]); });
  assert.equal(await page.locator(".toast .btn").getAttribute("aria-label"), "Undo");
  assert.equal(await page.locator("dialog.menu[data-creato]").getAttribute("aria-label"), "Actions");
  assert.deepEqual(errori, []);
  await contesto.close();
});
