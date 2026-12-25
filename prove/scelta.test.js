// Scelta e chips: aspetto della voce scelta, misure, a capo, reset, voci nate dopo, fuoco, spente, colori forzati.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

const PAGINA = "campionario/pezzi/scelta.html";
let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const voce = (tipo, nome, testo, altro = "") => `<label><input type="${tipo}" name="${nome}" ${altro}><span>${testo}</span></label>`;
const BANCO = `
  <form id="f" class="modulo">
    <fieldset class="fld"><legend class="fld-l">Turno</legend><div class="choice" id="turno">${voce("radio", "t", "Mattina", "checked")}${voce("radio", "t", "Sera")}</div></fieldset>
    <fieldset class="fld"><legend class="fld-l">Giorni</legend><div class="chips" id="giorni">${voce("checkbox", "g", "Lunedì", "checked")}${voce("checkbox", "g", "Martedì")}${voce("checkbox", "g", "Mercoledì", "disabled")}</div></fieldset>
    <fieldset class="fld" disabled><legend class="fld-l">Spento</legend><div class="chips" id="spento">${voce("checkbox", "s", "Marzo")}</div></fieldset>
    <fieldset class="fld"><legend class="fld-l">Settore</legend><div class="chips tinta-azzurro" id="tinta">${voce("checkbox", "a", "Sport", "checked")}${voce("checkbox", "a", "Cultura")}</div></fieldset>
    <nav class="choice" id="vista" aria-label="Vista"><a href="#a" aria-current="page"><span>Elenco</span></a><a href="#b"><span>Mese</span></a></nav>
    <button type="reset" class="btn">Azzera</button>
  </form>`;

async function banco(opzioni = misure(1440), html = BANCO, hash = "") {
  const r = await apri(amb.browser, amb.url(PAGINA + hash), opzioni);
  await r.page.evaluate((html) => { document.querySelector("main").innerHTML = html; }, html);
  return r;
}
// l'aspetto della voce n del gruppo, dopo la fine di ogni transizione
const aspetto = (page, gruppo, n = 0) => page.locator(`${gruppo} span`).nth(n).evaluate((e) => {
  const s = getComputedStyle(e);
  return { fondo: s.backgroundColor, ombra: s.boxShadow, scritta: s.color };
});
const bianco = "rgb(255, 255, 255)", velo = "rgb(239, 237, 231)", inchiostro = "rgb(28, 27, 25)";
const spuntata = (page, gruppo) => page.locator(`${gruppo} input`).evaluateAll((l) => l.map((i) => i.checked));

test("la scelta è bianca con l'ombra; la chip scelta ha il contorno di 2 px; i collegamenti come le voci", async () => {
  const { page, contesto } = await banco();
  assert.deepEqual(await aspetto(page, "#turno", 0), { fondo: bianco, ombra: "rgba(0, 0, 0, 0.14) 0px 1px 3px 0px", scritta: inchiostro });
  assert.deepEqual(await aspetto(page, "#vista", 0), await aspetto(page, "#turno", 0));
  assert.equal((await aspetto(page, "#vista", 1)).ombra, "none");
  assert.equal((await aspetto(page, "#turno", 1)).ombra, "none");
  assert.deepEqual(await aspetto(page, "#giorni", 0), { fondo: bianco, ombra: `${inchiostro} 0px 0px 0px 2px inset`, scritta: inchiostro });
  assert.deepEqual(await aspetto(page, "#giorni", 1), { fondo: velo, ombra: "none", scritta: inchiostro });
  await contesto.close();
});

test("italiano: «quante se ne vogliono»", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(1440));
  const testo = await page.locator("main").innerText();
  assert.equal(testo.match(/quante se ne vogliono/g)?.length, 2);
  assert.doesNotMatch(testo, /se ne vuole/);
  await contesto.close();
});

test("con la tinta: vetro e scritta della tinta; scelta, stesso fondo col contorno nella scritta. Sul gruppo o sulla voce", async () => {
  const { page, contesto } = await banco();
  const vetro = "rgba(112, 198, 255, 0.38)", scritta = "rgb(32, 75, 109)";
  assert.deepEqual(await aspetto(page, "#tinta", 0), { fondo: vetro, ombra: `${scritta} 0px 0px 0px 2px inset`, scritta });
  assert.deepEqual(await aspetto(page, "#tinta", 1), { fondo: vetro, ombra: "none", scritta });
  await page.locator("#giorni label").nth(1).evaluate((e) => e.classList.add("tinta-azzurro"));
  assert.deepEqual(await aspetto(page, "#giorni", 1), { fondo: vetro, ombra: "none", scritta });
  await contesto.close();
});

test("la scelta ha il fondo velo; il conto è più piccolo e grigio; aria-current=\"false\" non è la voce corrente", async () => {
  const link = (testo, corrente) => `<a href="#x" aria-current="${corrente}"><span>${testo} <small>7</small></span></a>`;
  const { page, contesto } = await banco(misure(1440), `<nav class="choice" id="c">${link("Elenco", "false")}${link("Mese", "page")}</nav><nav class="chips" id="h">${link("Sport", "false")}${link("Coro", "page")}</nav>`);
  assert.equal(await page.locator("#c").evaluate((e) => getComputedStyle(e).backgroundColor), velo);
  assert.equal((await aspetto(page, "#c", 0)).ombra, "none");
  assert.notEqual((await aspetto(page, "#c", 1)).ombra, "none");
  assert.equal((await aspetto(page, "#h", 0)).ombra, "none");
  assert.notEqual((await aspetto(page, "#h", 1)).ombra, "none");
  const conto = await page.locator("#c small").first().evaluate((e) => {
    const p = document.body.appendChild(document.createElement("i"));
    p.style.cssText = "font-size:var(--corpo-secondario);color:var(--grigio)";
    return [e, p].map((x) => `${getComputedStyle(x).fontSize} ${getComputedStyle(x).color}`);
  });
  assert.equal(conto[0], conto[1]);
  await contesto.close();
});

test("col mouse sopra la chip non scelta si scurisce; la scelta e il dito no", async () => {
  for (const larghezza of [1440, 390]) {
    const { page, contesto } = await banco(misure(larghezza));
    for (const [gruppo, n, cambia] of [["#giorni", 1, true], ["#tinta", 1, true], ["#giorni", 0, false]]) {
      const prima = (await aspetto(page, gruppo, n)).fondo;
      await page.locator(`${gruppo} label`).nth(n).hover();
      await page.waitForTimeout(100);
      const dopo = (await aspetto(page, gruppo, n)).fondo;
      assert.equal(dopo !== prima, cambia && larghezza > 760, `${larghezza} ${gruppo} ${n}: ${dopo}`);
    }
    await contesto.close();
  }
});

test("alte 36 col mouse e 44 col dito; due e tre voci larghe uguali su una riga", async () => {
  for (const [larghezza, alto] of [[1440, 36], [390, 44], [360, 44]]) {
    const tre = ["Anno", "Mese", "Settimana"].map((t) => voce("radio", "c", t)).join("");
    const { page, contesto } = await banco(misure(larghezza), `<div class="choice">${voce("radio", "d", "Sì")}${voce("radio", "d", "Non ancora")}</div><div class="choice">${tre}</div>`);
    const righe = await page.evaluate(() => [...document.querySelectorAll(".choice")].map((g) => [...g.children].map((v) => [v.offsetTop, v.offsetWidth, v.offsetHeight])));
    assert.deepEqual(righe.map((r) => r.length), [2, 3]);
    for (const r of righe) {
      assert.equal(new Set(r.map(([y]) => y)).size, 1, `${larghezza}: una riga`);
      assert.ok(Math.max(...r.map((v) => v[1])) - Math.min(...r.map((v) => v[1])) <= 1, `${larghezza}: ${r}`);
      assert.deepEqual(r.map((v) => v[2]), r.map(() => alto), `${larghezza}`);
    }
    await contesto.close();
  }
});

test("le parole intere non si spezzano; una lunghissima va a capo dentro la voce", async () => {
  for (const larghezza of [360, 390, 1440]) {
    for (const hash of ["", "#grande"]) {
      const { page, contesto } = await apri(amb.browser, amb.url(PAGINA + hash), misure(larghezza));
      const male = await page.evaluate(() => [...document.querySelectorAll(".choice span, .chips span")].flatMap((s) => {
        const fuori = s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > s.closest(".choice,.chips").getBoundingClientRect().right + 0.5;
        const spezzate = [];
        const giro = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
        while (giro.nextNode()) for (const m of giro.currentNode.textContent.matchAll(/[^\s]+/g)) {
          if (m[0].length > 30) continue;
          const r = document.createRange();
          r.setStart(giro.currentNode, m.index);
          r.setEnd(giro.currentNode, m.index + m[0].length);
          if (r.getClientRects().length > 1) spezzate.push(m[0]);
        }
        return fuori || spezzate.length ? [`${s.textContent.slice(0, 30)} ${fuori ? "esce" : ""} ${spezzate}`] : [];
      }));
      assert.deepEqual(male, [], `${larghezza}${hash}`);
      await contesto.close();
    }
  }
});

test("si toccano e si ridisegnano dopo form.reset()", async () => {
  const { page, contesto } = await banco(misure(390));
  const prima = [await aspetto(page, "#turno", 0), await aspetto(page, "#giorni", 0), await aspetto(page, "#tinta", 1)];
  await page.getByRole("radio", { name: "Sera" }).tap();
  await page.getByRole("checkbox", { name: "Lunedì" }).tap();
  await page.getByRole("checkbox", { name: "Cultura" }).tap();
  assert.deepEqual(await spuntata(page, "#turno"), [false, true]);
  assert.deepEqual(await spuntata(page, "#giorni"), [false, false, false]);
  await page.waitForTimeout(250);
  assert.equal((await aspetto(page, "#turno", 0)).ombra, "none");
  assert.equal((await aspetto(page, "#giorni", 0)).ombra, "none");
  await page.evaluate(() => document.getElementById("f").reset());
  await page.waitForTimeout(250);
  assert.deepEqual([await aspetto(page, "#turno", 0), await aspetto(page, "#giorni", 0), await aspetto(page, "#tinta", 1)], prima);
  await contesto.close();
});

test("tastiera: l'anello si vede sulla voce, le frecce cambiano scelta, le voci nate dopo si raggiungono", async () => {
  const { page, contesto } = await banco();
  const anello = () => page.evaluate(() => {
    const el = document.activeElement, s = getComputedStyle(el.type ? el.nextElementSibling : el);
    return [el.closest("label,a").textContent, s.outlineStyle, s.outlineWidth];
  });
  await page.keyboard.press("Tab");
  assert.deepEqual(await anello(), ["Mattina", "solid", "3px"]);
  await page.evaluate((voci) => {
    document.getElementById("turno").insertAdjacentHTML("beforeend", voci[0]);
    document.getElementById("giorni").insertAdjacentHTML("beforeend", voci[1]);
  }, [voce("radio", "t", "Notte"), voce("checkbox", "g", "Giovedì")]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await anello(), ["Notte", "solid", "3px"]);
  assert.deepEqual(await spuntata(page, "#turno"), [false, false, true]);
  for (const nome of ["Lunedì", "Martedì", "Giovedì"]) {
    await page.keyboard.press("Tab");
    assert.deepEqual(await anello(), [nome, "solid", "3px"]);
  }
  await page.keyboard.press("Space");
  assert.deepEqual(await spuntata(page, "#giorni"), [true, false, false, true]);
  await page.keyboard.press("Tab"); // il gruppo spento si salta
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.deepEqual(await anello(), ["Elenco", "solid", "3px"]);
  await contesto.close();
});

test("dopo un tocco o un clic nessun anello sulla voce", async () => {
  for (const larghezza of [390, 1440]) {
    const { page, contesto } = await banco(misure(larghezza));
    for (const nome of ["Sera", "Martedì"]) {
      await page.getByLabel(nome)[larghezza < 760 ? "tap" : "click"]();
      assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement.nextElementSibling).outlineStyle), "none", nome);
    }
    await contesto.close();
  }
});

test("spente, una voce o tutto il gruppo: opache al 40% e non si scelgono", async () => {
  const { page, contesto } = await banco();
  for (const [gruppo, n] of [["#giorni", 2], ["#spento", 0]]) {
    assert.equal(await page.locator(`${gruppo} span`).nth(n).evaluate((e) => getComputedStyle(e).opacity), "0.4");
    await page.locator(`${gruppo} input`).nth(n).click({ force: true });
    assert.equal((await spuntata(page, gruppo))[n], false);
  }
  await contesto.close();
});

test("premuta si stringe a .97 e il tocco arriva lo stesso; con «movimento ridotto» no", async () => {
  for (const [ridotto, atteso] of [["no-preference", "matrix(0.97, 0, 0, 0.97, 0, 0)"], ["reduce", "none"]]) {
    const { page, contesto } = await banco(misure(1440, { reducedMotion: ridotto }));
    for (const [gruppo, n] of [["#turno", 1], ["#giorni", 1], ["#vista", 1]]) {
      const span = page.locator(`${gruppo} span`).nth(n);
      const r = await span.boundingBox();
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(250);
      assert.equal(await span.evaluate((e) => getComputedStyle(e).transform), atteso, `${gruppo} ${ridotto}`);
      await page.mouse.up();
    }
    assert.deepEqual([await spuntata(page, "#turno"), (await spuntata(page, "#giorni"))[1]], [[false, true], true]);
    await contesto.close();
  }
});

test("colori forzati: la voce scelta si distingue", async () => {
  const { page, contesto } = await banco(misure(1440, { forcedColors: "active" }));
  for (const gruppo of ["#turno", "#giorni", "#tinta", "#vista"]) {
    assert.notEqual((await aspetto(page, gruppo, 0)).fondo, (await aspetto(page, gruppo, 1)).fondo, gruppo);
  }
  await contesto.close();
});

test("colori forzati: la voce scelta di un gruppo spento non sta sul colore di selezione, e si distingue lo stesso", async () => {
  const gruppo = (classe, id) => `<fieldset class="fld" disabled><div class="${classe}" id="${id}">${voce("radio", id, "2026 <small>12</small>", "checked")}${voce("radio", id, "2025")}</div></fieldset>`;
  for (const colorScheme of ["light", "dark"]) {
    const { page, contesto } = await banco(misure(1440, { forcedColors: "active", colorScheme }), gruppo("choice", "anno") + gruppo("chips", "mese"));
    const sistema = await page.evaluate(() => {
      const p = document.body.appendChild(document.createElement("i"));
      p.style.cssText = "forced-color-adjust:none;background:Highlight;color:GrayText";
      return { selezione: getComputedStyle(p).backgroundColor, spento: getComputedStyle(p).color };
    });
    for (const id of ["#anno", "#mese"]) {
      const [scelta, altra] = await page.locator(`${id} span`).evaluateAll((l) => l.map((e) => {
        const s = getComputedStyle(e), n = e.querySelector("small");
        return { fondo: s.backgroundColor, scritta: s.color, conto: n && getComputedStyle(n).color, bordo: `${s.borderTopWidth} ${s.borderTopStyle}` };
      }));
      assert.notEqual(scelta.fondo, sistema.selezione, `${id} ${colorScheme}: fondo di selezione`);
      assert.deepEqual([scelta.scritta, scelta.conto], [sistema.spento, sistema.spento], `${id} ${colorScheme}`);
      assert.equal(scelta.bordo, "2px solid", `${id} ${colorScheme}`);
      assert.notEqual(altra.bordo, "2px solid", `${id} ${colorScheme}`);
    }
    await contesto.close();
  }
});

test("«trasparenza ridotta»: la chip tinta usa il pastello", async () => {
  const { page, contesto } = await banco();
  const cdp = await contesto.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] });
  assert.equal((await aspetto(page, "#tinta", 1)).fondo, "rgb(208, 236, 255)");
  await contesto.close();
});

test("senza script si sceglie e si torna indietro lo stesso", async () => {
  const { page, contesto } = await apri(amb.browser, amb.url(PAGINA), misure(390, { javaScriptEnabled: false }));
  const giorni = page.getByRole("group", { name: "Giorni" });
  await giorni.getByRole("checkbox", { name: "Martedì" }).tap();
  assert.equal(await giorni.getByRole("checkbox", { name: "Martedì" }).isChecked(), true);
  await page.getByRole("button", { name: "Azzera" }).tap();
  assert.equal(await giorni.getByRole("checkbox", { name: "Martedì" }).isChecked(), false);
  await contesto.close();
});

// Safari non dà :focus-visible al radio raggiunto con la freccia: lo script lo segna con data-anello
const segnati = (page) => page.locator("[data-anello]").evaluateAll((l) => l.map((e) => e.closest("label").textContent));

test("freccia: il radio raggiunto è segnato; il segno va via con Tab e con un clic, anche nelle chips, RTL e voci nate dopo", async () => {
  const radio = (classe, id, extra = "") => `<div class="${classe}" id="${id}" ${extra}>${voce("radio", id, "Uno " + id, "checked")}${voce("radio", id, "Due " + id)}</div>`;
  const { page, contesto } = await banco(misure(1440), radio("choice", "a") + radio("chips", "b") + radio("choice", "c", 'dir="rtl"') + '<button class="btn">Fine</button>');
  await page.keyboard.press("Tab");
  assert.deepEqual(await segnati(page), [], "con Tab basta :focus-visible");
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await segnati(page), ["Due a"]);
  await page.keyboard.press("ArrowUp");
  assert.deepEqual(await segnati(page), ["Uno a"]);
  await page.keyboard.press("Tab");
  assert.deepEqual(await segnati(page), []);
  await page.keyboard.press("ArrowDown");
  assert.deepEqual(await segnati(page), ["Due b"]);
  await page.getByLabel("Due b").click(); // già col fuoco: il clic toglie il segno
  assert.deepEqual(await segnati(page), []);
  await page.getByLabel("Uno b").click();
  assert.deepEqual(await segnati(page), [], "un clic da solo non segna");
  await page.evaluate((v) => document.getElementById("c").insertAdjacentHTML("beforeend", v), voce("radio", "c", "Tre c"));
  await page.getByLabel("Due c").focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal((await segnati(page)).length, 1);
  await contesto.close();
});

test("una freccia che non sposta il fuoco, col keyup perso, non segna il clic dopo", async () => {
  const { page, contesto } = await banco(misure(1440), `<div class="choice">${voce("radio", "solo", "Sola")}</div><div class="choice">${voce("radio", "altri", "Altra")}</div>`);
  await page.keyboard.press("Tab");
  await page.keyboard.down("ArrowRight");
  await page.getByLabel("Altra").click();
  assert.deepEqual(await segnati(page), []);
  await contesto.close();
});

test("con data-anello l'anello c'è anche senza :focus-visible, e solo col fuoco", async () => {
  const { page, contesto } = await banco();
  const sera = page.getByRole("radio", { name: "Sera" });
  const anello = () => sera.evaluate((e) => [e.matches(":focus-visible"), getComputedStyle(e.nextElementSibling).outlineStyle]);
  await sera.click();
  assert.deepEqual(await anello(), [false, "none"]);
  await sera.evaluate((e) => e.setAttribute("data-anello", ""));
  assert.deepEqual(await anello(), [false, "solid"]);
  await sera.evaluate((e) => e.blur());
  await sera.evaluate((e) => e.setAttribute("data-anello", ""));
  assert.deepEqual(await anello(), [false, "none"]);
  await contesto.close();
});
