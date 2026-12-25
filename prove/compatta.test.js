// La misura «compatta»: misure e pesi dei comandi, che cosa resta col dito, e ciò che non deve muoversi.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");

let amb;
test.before(async () => { amb = await avvia(); });
test.after(async () => { await amb.chiudi(); });

const ic = (nome) => `<svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#${nome}"/></svg>`;
const btn = (id, classi, dentro, altro = "") => `<p><button type="button" class="btn ${classi}" id="${id}" ${altro}>${dentro}</button></p>`;
const PULSANTI = btn("normale", "", "Annulla") + btn("pri", "pri", "Salva") + btn("piccolo", "nero piccolo", "Iscrivi") + btn("ampio", "ampio", "Continua")
  + btn("ib", "ib", ic("pencil"), 'aria-label="Modifica"') + btn("ib-piccolo", "ib piccolo", ic("pencil"), 'aria-label="Modifica"') + btn("ib-ampio", "ib ampio", ic("pencil"), 'aria-label="Modifica"')
  + btn("prima", "", `${ic("check")}Salva`) + btn("dopo", "", `Avanti${ic("chevron-right")}`) + btn("due", "", `${ic("check")}Avanti${ic("chevron-right")}`)
  + btn("prima-piccolo", "piccolo", `${ic("check")}Salva`) + btn("dopo-ampio", "ampio", `Avanti${ic("chevron-right")}`);
const BANCO = `${PULSANTI}
  <label class="drow sola" id="sola"><span class="drow-t">Avvisi</span><input type="checkbox" role="switch" class="sw" id="sw" checked></label>
  <div class="choice" id="choice"><label><input type="radio" name="c" checked><span id="scelta">${ic("check")}Mese</span></label><label><input type="radio" name="c"><span id="non-scelta">${ic("check")}Anno</span></label></div>
  <div class="chips"><label><input type="checkbox" checked><span id="chip-acceso">${ic("check")}Soci</span></label><label><input type="checkbox"><span id="chip">A</span></label></div>
  <nav class="viste" aria-label="Viste"><a href="#a" aria-current="page" id="aperta">${ic("check")}Elenco<small>3</small></a><a href="#b" id="chiusa">Quote</a></nav>
  <div class="card"><div class="srow" id="srow"><span class="srow-d">3 mag</span><span class="srow-tx"><span class="srow-t">Quota</span></span><button type="button" class="riga-menu" id="menu" aria-label="Azioni">${ic("pencil")}</button></div></div>
  <p><a class="btn passo" href="#r" id="passo"><b>2</b>Verifica</a></p>
  <header class="bar"><div class="acts">${btn("f1", "", `${ic("check")}Pausa`)}${btn("f2", "", `${ic("check")}Salta fase`)}<a class="btn passo" href="#r" id="f3"><b>3</b>Invio</a></div></header>`;

async function banco(larghezza, classi) {
  const r = await apri(amb.browser, amb.url("campionario/pezzi/pulsante.html"), misure(larghezza));
  await r.page.evaluate(([html, classi]) => {
    document.documentElement.className = classi;
    document.querySelector("main").innerHTML = html;
  }, [BANCO, classi]);
  await r.page.waitForTimeout(300);
  return r;
}

// altezza, lati, corpo, interlinea, peso di ogni comando; il resto dove serve
const leggi = (page) => page.evaluate(() => {
  const st = (id, q) => getComputedStyle(document.getElementById(id), q);
  const q = (id) => { const e = document.getElementById(id); return [e.offsetWidth, e.offsetHeight]; };
  const voce = (id) => [q(id)[1], st(id).paddingLeft, st(id).fontSize, st(id).lineHeight, st(id).fontWeight].join(" ");
  return {
    ...Object.fromEntries(["normale", "pri", "piccolo", "ampio", "sola", "scelta", "non-scelta", "chip-acceso", "chip", "aperta", "chiusa"].map((id) => [id, voce(id)])),
    ib: ["ib", "ib-piccolo", "ib-ampio"].map((id) => q(id).join("×")),
    contenitore: q("choice")[1],
    chipTondo: q("chip")[0] >= q("chip")[1],
    sw: [...q("sw"), st("sw", "::before").width, st("sw", "::before").height, st("sw", "::before").transform],
    menu: [...q("menu"), st("menu").backgroundColor, st("menu").color, parseFloat(st("srow").paddingRight)],
    tondo: document.querySelector("#passo>b").offsetWidth,
  };
});

const TRASPARENTE = "rgba(0, 0, 0, 0)", GRIGIO = "rgb(69, 68, 63)", TASTO = "rgb(236, 233, 225)", INCHIOSTRO = "rgb(28, 27, 25)";
test("senza compatta i valori di sempre; con «testo grande» la compatta non conta", async () => {
  for (const [larghezza, alto] of [[1440, 36], [390, 44]]) {
    const senza = await banco(larghezza, "");
    const letto = await leggi(senza.page);
    letto.menu.pop();
    const b = `${alto} 16px 18px 24px 500`, voce = (lato) => `${alto} ${lato}px 18px 28px 400`;
    assert.deepEqual(letto, {
      normale: b, pri: b, piccolo: b, ampio: b, sola: b,
      scelta: voce(12), "non-scelta": voce(12), "chip-acceso": voce(16), chip: voce(16), aperta: voce(12), chiusa: voce(12),
      ib: Array(3).fill(`${alto}×${alto}`), contenitore: alto + 8, chipTondo: true,
      sw: [52, 32, "28px", "28px", "matrix(1, 0, 0, 1, 20, 0)"], menu: [44, 44, TRASPARENTE, GRIGIO], tondo: 28,
    }, `${larghezza}`);
    await senza.contesto.close();
    const [grande, insieme] = [await banco(larghezza, "grande"), await banco(larghezza, "grande compatta")];
    assert.deepEqual(await leggi(insieme.page), await leggi(grande.page), `${larghezza} grande`);
    await grande.contesto.close();
    await insieme.contesto.close();
  }
});

const COMPATTI = {
  normale: "36 14px 15px 20px 410",
  pri: "36 14px 15px 20px 550",
  piccolo: "35 10px 15px 20px 440",
  ampio: "44 18px 15px 20px 410",
  sola: "36 16px 15px 20px 410",
  scelta: "28 12px 15px 20px 500",
  "non-scelta": "28 12px 15px 20px 370",
  "chip-acceso": "35 10px 15px 20px 370",
  chip: "35 10px 15px 20px 370",
  aperta: "28 12px 15px 20px 500",
  chiusa: "28 12px 15px 20px 370",
};

test("compatta col mouse: misure e pesi di ogni comando; sopra e aperto il ⋯ si stacca dal suo fondo", async () => {
  const { page, contesto } = await banco(1440, "compatta");
  const letto = await leggi(page);
  assert.ok(letto.menu.pop() >= 34 + 32, "la riga riserva il posto del ⋯");
  assert.deepEqual(letto, {
    ...COMPATTI, ib: ["36×36", "35×35", "44×44"], contenitore: 36, chipTondo: true,
    sw: [36, 21, "17px", "17px", "matrix(1, 0, 0, 1, 15, 0)"], menu: [34, 34, TASTO, INCHIOSTRO], tondo: 26,
  });
  const fondo = () => page.locator("#menu").evaluate((e) => getComputedStyle(e).backgroundColor);
  await page.locator("#menu").hover();
  await page.waitForTimeout(400);
  assert.notEqual(await fondo(), TASTO, "sopra");
  await page.mouse.move(0, 0);
  await page.locator("#menu").evaluate((e) => e.setAttribute("aria-expanded", "true"));
  await page.waitForTimeout(400);
  assert.notEqual(await fondo(), TASTO, "aperto");
  // ciò che la compatta non tocca
  const altri = await page.evaluate(() => {
    document.querySelector("main").innerHTML = '<input class="inp"><button type="button" class="tendina">Anno</button><span class="trow-ic"></span>';
    return [...document.querySelector("main").children].map((e) => e.offsetHeight);
  });
  assert.deepEqual(altri, [44, 36, 36]);
  await contesto.close();
});

test("compatta col dito: altezze, interruttore e ⋯ da dito; corpi, pesi, lati e colori compatti", async () => {
  const { page, contesto } = await banco(390, "compatta");
  const letto = await leggi(page);
  letto.menu.pop();
  const alti = Object.fromEntries(Object.entries(COMPATTI).map(([id, v]) => [id, v.replace(/^\d+/, "44")]));
  assert.deepEqual(letto, {
    ...alti, ib: Array(3).fill("44×44"), contenitore: 52, chipTondo: true,
    sw: [52, 32, "28px", "28px", "matrix(1, 0, 0, 1, 20, 0)"], menu: [44, 44, TASTO, INCHIOSTRO], tondo: 26,
  });
  await contesto.close();
});

test("icona e parola: in compatta l'icona sta 4 più vicina al bordo, prima o dopo la parola", async () => {
  for (const [classi, vicino, lontano] of [["", 16, 16], ["compatta", 10, 14]]) {
    const { page, contesto } = await banco(1440, classi);
    const distanze = (id) => page.locator(`#${id}`).evaluate((b) => {
      const scrittura = document.createRange();
      scrittura.selectNodeContents([...b.childNodes].find((x) => x.nodeType === 3));
      const t = scrittura.getBoundingClientRect(), q = b.getBoundingClientRect(), i = b.querySelector("svg").getBoundingClientRect();
      const prima = i.left < t.left;
      return (prima ? [i.left - q.left, t.left - i.right, q.right - t.right] : [q.right - i.right, i.left - t.right, t.left - q.left]).map(Math.round);
    });
    for (const id of ["prima", "dopo"]) assert.deepEqual(await distanze(id), [vicino, 8, lontano], `${id} «${classi}»`);
    assert.equal(await page.locator("#ib").evaluate((b) => {
      const q = b.getBoundingClientRect(), i = b.querySelector("svg").getBoundingClientRect();
      return Math.round(i.left - q.left - (q.right - i.right));
    }), 0, "solo icona: al centro");
    await contesto.close();
  }
});

test("in attesa la larghezza non cambia: icona prima, dopo, prima e dopo, sola, e nella barra fitta", async () => {
  const ID = ["ib", "ib-piccolo", "ib-ampio", "prima", "dopo", "due", "prima-piccolo", "dopo-ampio", "f1", "f2"];
  for (const larghezza of [1440, 390]) {
    for (const classi of ["", "compatta"]) {
      const { page, contesto } = await banco(larghezza, classi);
      assert.equal(await page.locator(".bar").evaluate((e) => e.classList.contains("fitta")), true);
      const scatole = () => page.evaluate((id) => id.map((i) => { const e = document.getElementById(i); return `${i} ${e.offsetLeft} ${e.offsetWidth} ${e.offsetHeight}`; }), ID);
      const prima = await scatole();
      await page.evaluate((id) => id.forEach((i) => document.getElementById(i).setAttribute("aria-busy", "true")), ID);
      assert.deepEqual(await scatole(), prima, `${larghezza} «${classi}» subito`);
      await page.waitForTimeout(1500);
      assert.deepEqual(await scatole(), prima, `${larghezza} «${classi}» con l'anello`);
      await contesto.close();
    }
  }
});

test("passo: il tondo è concentrico alla punta della pillola, anche nella barra fitta", async () => {
  for (const larghezza of [1440, 390]) {
    for (const classi of ["", "compatta", "grande"]) {
      const { page, contesto } = await banco(larghezza, classi);
      for (const id of ["passo", "f3"]) {
        const [dx, dy, mezzo] = await page.locator(`#${id}`).evaluate((e) => {
          const q = e.getBoundingClientRect(), t = e.querySelector("b").getBoundingClientRect();
          return [t.left + t.width / 2 - q.left, t.top + t.height / 2 - q.top, q.height / 2];
        });
        assert.ok(Math.abs(dx - mezzo) < 0.6 && Math.abs(dy - mezzo) < 0.6, `${larghezza} «${classi}» ${id}: centro ${dx},${dy}, punta ${mezzo}`);
      }
      await contesto.close();
    }
  }
});

test("sola icona senza ib: mai più stretta che alta; le regole dell'app vincono come prima", async () => {
  for (const larghezza of [1440, 390]) {
    const { page, contesto } = await banco(larghezza, "compatta");
    const letto = await page.evaluate((icona) => {
      const main = document.querySelector("main");
      const stile = document.createElement("style");
      stile.textContent = ".btn{font-weight:400}.mio{gap:2px}";
      main.insertAdjacentHTML("beforeend", ["", "piccolo", "ampio"].map((c) => `<p><button type="button" class="btn ${c}" data-sola aria-label="Chiudi">${icona}</button></p>`).join("")
        + `<p><button type="button" class="btn pri mio" id="app">${icona}Salva</button></p>`);
      main.append(stile);
      const app = getComputedStyle(document.getElementById("app"));
      return { sole: [...document.querySelectorAll("[data-sola]")].map((e) => [e.offsetWidth, e.offsetHeight]), app: [app.fontWeight, app.columnGap] };
    }, ic("x"));
    assert.ok(letto.sole.every(([l, a]) => l >= a), `${larghezza}: ${letto.sole}`);
    assert.deepEqual(letto.app, ["400", "2px"]);
    await contesto.close();
  }
});
