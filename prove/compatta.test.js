// La misura «compatta»: misure e pesi dei comandi, che cosa resta col dito, e ciò che non deve muoversi.
const test = require("node:test");
const assert = require("node:assert/strict");
const { avvia, misure, apri } = require("./aiuto");
// le misure compatte che si scelgono nei token: le attese le leggono da lì
const TOKEN = require("../tokens.json").compatta;
const tk = (n) => parseFloat(TOKEN[n].$value);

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

const PULSANTE = tk("pulsante-altezza"), PICCOLO = tk("pulsante-piccolo-altezza"), AMPIO = tk("pulsante-ampio-altezza"), RIGA_MENU = tk("riga-menu-altezza");
const COMPATTI = {
  normale: `${PULSANTE} 14px 15px 20px 410`,
  pri: `${PULSANTE} 14px 15px 20px 550`,
  piccolo: `${PICCOLO} 10px 15px 20px 440`,
  ampio: `${AMPIO} 18px 15px 20px 410`,
  sola: `${PULSANTE} 16px 15px 20px 410`,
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
  assert.ok(letto.menu.pop() >= RIGA_MENU + 32, "la riga riserva il posto del ⋯");
  assert.deepEqual(letto, {
    ...COMPATTI, ib: [PULSANTE, PICCOLO, AMPIO].map((l) => `${l}×${l}`), contenitore: 36, chipTondo: true,
    sw: [36, 21, "17px", "17px", "matrix(1, 0, 0, 1, 15, 0)"], menu: [RIGA_MENU, RIGA_MENU, TASTO, INCHIOSTRO], tondo: 26,
  });
  // nel piccolo testo e icona ci stanno interi, e nessun bersaglio scende sotto 24
  assert.deepEqual(await page.evaluate(() => ["piccolo", "prima-piccolo", "ib-piccolo"].filter((id) => {
    const b = document.getElementById(id), q = b.getBoundingClientRect(), r = document.createRange();
    r.selectNodeContents(b);
    const c = r.getBoundingClientRect();
    return c.height > 0 && (c.top < q.top - 0.5 || c.bottom > q.bottom + 0.5 || b.scrollHeight > b.clientHeight);
  })), []);
  assert.ok(Math.min(PICCOLO, RIGA_MENU) >= 24);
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
  assert.deepEqual(altri, [tk("campo-altezza"), PULSANTE, PULSANTE]);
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
        const [dx, dy, mezzo, dentro] = await page.locator(`#${id}`).evaluate((e) => {
          const q = e.getBoundingClientRect(), t = e.querySelector("b").getBoundingClientRect();
          return [t.left + t.width / 2 - q.left, t.top + t.height / 2 - q.top, q.height / 2, t.top >= q.top && t.bottom <= q.bottom];
        });
        assert.ok(dentro, `${larghezza} «${classi}» ${id}: il tondo esce dal pulsante`);
        assert.equal(mezzo * 2, larghezza < 760 ? 44 : classi === "compatta" ? PULSANTE : 36, `${larghezza} «${classi}» ${id}: alto quanto un pulsante`);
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

// ---------- campi, menu, tabella, caselle, comandi senza fondo ----------

const TASTO_SOPRA = "--tasto-sopra", VELO = "rgb(239, 237, 231)", BIANCO = "rgb(255, 255, 255)";
const nudo = (id, classi, dentro, altro = "") => `<button type="button" class="btn nudo ${classi}" id="${id}" ${altro}>${dentro}</button>`;
const tendina = (id, altro = "") => `<select class="inp nudo" id="${id}" aria-label="Stato" ${altro}><option>HHHH</option><option>Una voce molto più lunga</option></select>`;

async function pagina(larghezza, classi, html, altro = {}) {
  const r = await apri(amb.browser, amb.url("campionario/pezzi/opzione.html"), misure(larghezza, altro));
  await r.page.evaluate(([html, classi]) => {
    document.documentElement.className = classi;
    document.querySelector("main").innerHTML = html;
  }, [html, classi]);
  await r.page.waitForTimeout(300);
  return r;
}
// gli stili calcolati di un elemento, in fila
const stile = (page, sel, chiavi) => page.locator(sel).evaluate((e, k) => k.map((x) => getComputedStyle(e)[x]), chiavi);
const alto = (page, sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().height);
const colore = (page, nome) => page.evaluate((n) => {
  const i = document.body.appendChild(document.createElement("i"));
  i.style.background = `var(${n})`;
  const c = getComputedStyle(i).backgroundColor;
  i.remove();
  return c;
}, nome);

test("cifre in colonna solo dove servono: cifra, conti, importi, avanzamento e celle n", async () => {
  for (const classi of ["", "compatta"]) {
    const { page, contesto } = await pagina(1440, classi, `<p id="testo">111</p><button type="button" class="btn" id="pulsante">111</button><input class="inp" id="campo" value="111" aria-label="x">
      <p class="cifra" id="cifra">111</p><span class="tendina-n" id="conto">11</span><div class="card"><div class="srow"><span class="srow-tx"><span class="srow-t" id="nome">111</span></span><span class="srow-a" id="importo">11</span></div></div>
      <div class="avanzamento"><div class="avanzamento-t"><span>A</span><span id="quantita">1 di 4</span></div></div>
      <table class="tab"><thead><tr><th class="n" id="testa">1</th></tr></thead><tbody><tr><th scope="row" id="riga">111</th><td class="n" id="n">11</td><td id="cella">11</td></tr></tbody></table>`);
    const cifre = (ids) => page.evaluate((ids) => ids.map((i) => getComputedStyle(document.getElementById(i)).fontVariantNumeric), ids);
    assert.deepEqual(await cifre(["cifra", "conto", "importo", "quantita", "testa", "n"]), Array(6).fill("tabular-nums"), classi);
    assert.deepEqual(await cifre(["testo", "pulsante", "campo", "nome", "riga", "cella"]), Array(6).fill("normal"), classi);
    await contesto.close();
  }
});

const MISURE = `<input class="inp" id="campo" aria-label="Campo"><select class="inp" id="scelta" aria-label="Scelta"><option>Ragazzi e Adulti</option></select>
  <input class="inp" type="date" id="data" aria-label="Data" value="2026-12-31"><textarea class="inp" id="area" aria-label="Note"></textarea>
  <div class="fld-riga"><input class="inp" id="accanto" aria-label="Email"><button type="button" class="btn" id="invia">Invia</button></div>
  <div class="fld-u" id="unita"><input class="inp" id="quota" value="20"><label for="quota">€</label></div>
  <div class="cerca"><svg class="ic ic-media" aria-hidden="true"><use href="../../pindot/icone.svg#search"/></svg><input class="inp" type="search" aria-label="Cerca" placeholder="Cerca" value="Gdj"><button type="button" class="cerca-x" id="x" aria-label="Svuota">${ic("x")}</button></div>
  <div class="menu" role="group" style="display:flex"><button type="button" class="menu-v" id="voce">Voce</button></div>
  <div class="card"><div class="tab-w"><table class="tab"><thead><tr><th scope="col">Voce</th></tr></thead><tbody><tr id="riga"><th scope="row">Anna</th><td class="n">1</td></tr></tbody></table></div></div>
  <label class="casella" id="casella"><input type="checkbox"><span>Avvisi</span></label>
  <header class="bar"><div class="bar-nav"><div class="bar-l"><span class="bar-title">Soci</span></div></div><div class="acts"><button type="button" class="btn">Nuovo</button></div></header>
  <div class="toast" data-resta><span>Fatto</span></div>
  <p><button type="button" class="tendina" id="tendina">Anno</button></p><p><span class="trow-ic" id="tondo"></span></p>
  <table class="cal-g"><tbody><tr><td class="cal-d"><a href="#g" id="giorno">12</a></td></tr></tbody></table>`;

test("campi, voci di menu, righe di tabella e caselle: compatta col mouse, col dito, senza; barra e avviso non cambiano", async () => {
  const SENZA = { campo: 44, voce: 44, riga: 53, casella: 36, lato: 20, pulsante: 36 };
  const casi = [
    [1440, "", SENZA],
    [1440, "compatta", { campo: tk("campo-altezza"), voce: tk("menu-altezza"), riga: tk("tabella-altezza") + 1, casella: tk("casella-riga"), lato: tk("casella-lato"), pulsante: PULSANTE }],
    [390, "compatta", { campo: 44, voce: 44, riga: 49, casella: 44, lato: 20, pulsante: 44 }],
  ];
  for (const [larghezza, classi, attese] of casi) {
    const { page, contesto } = await pagina(larghezza, classi, MISURE);
    const dove = `${larghezza} «${classi}»`;
    for (const id of ["campo", "scelta", "data", "accanto", "unita", "x"]) assert.equal(await alto(page, `#${id}`), attese.campo, `${dove} ${id}`);
    assert.equal(await alto(page, "#area"), 96, `${dove} area`);
    assert.equal(await alto(page, "#voce"), attese.voce, `${dove} voce`);
    assert.equal(await alto(page, "#riga"), attese.riga, `${dove} riga`);
    assert.equal(await alto(page, "#casella"), attese.casella, `${dove} casella`);
    assert.equal(await alto(page, "#casella input"), attese.lato, `${dove} lato`);
    // chi segue il pulsante: filtro, tondo di riga, giorno del calendario
    for (const id of ["tendina", "tondo", "giorno", "invia"]) assert.equal(await alto(page, `#${id}`), attese.pulsante, `${dove} ${id}`);
    for (const sel of [".bar-l", ".acts", ".toast"]) assert.equal(await alto(page, sel), sel === ".acts" && larghezza < 760 ? 56 : 44, `${dove} ${sel}`);
    // nel campo basso niente è tagliato: testo e data ci stanno, la ✕ sta dentro, il pulsante accanto è centrato
    const male = await page.evaluate(() => {
      const fuori = [...document.querySelectorAll("#campo,#scelta,#data,#accanto,#quota,.cerca input")].filter((e) => e.scrollHeight > e.clientHeight || parseFloat(getComputedStyle(e).lineHeight) > e.clientHeight).map((e) => e.id || "cerca");
      const q = (s) => document.querySelector(s).getBoundingClientRect(), x = q("#x"), c = q(".cerca input"), a = q("#accanto"), b = q("#invia");
      if (x.top < c.top - 0.5 || x.bottom > c.bottom + 0.5) fuori.push("✕");
      if (Math.abs(a.top + a.height / 2 - b.top - b.height / 2) > 0.5) fuori.push("pulsante accanto");
      return fuori;
    });
    assert.deepEqual(male, [], dove);
    await contesto.close();
  }
});

test("spento: --spento dappertutto, e col fuoco mai sotto .7", async () => {
  const html = `<button type="button" class="btn" disabled>a</button><input class="inp" disabled aria-label="a"><div class="fld-u"><input class="inp" id="u" disabled><label for="u">€</label></div>
    <div class="choice"><label><input type="radio" disabled><span>a</span></label></div><div class="chips"><label><input type="checkbox" disabled><span>a</span></label></div>
    <input type="checkbox" role="switch" class="sw" disabled aria-label="a"><div class="menu" style="display:flex"><button type="button" class="menu-v" disabled>a</button><button type="button" class="menu-v" id="m" aria-disabled="true">b</button></div>
    <nav class="viste" aria-label="v"><a aria-disabled="true">a</a></nav><label class="casella"><input type="checkbox" disabled><span>a</span></label><button type="button" class="btn" id="b" aria-disabled="true">b</button>`;
  for (const [classi, spento] of [["", 0.4], ["compatta", tk("spento")]]) {
    const { page, contesto } = await pagina(1440, classi, html);
    const opaco = (sel) => page.locator(sel).evaluateAll((l) => l.map((e) => Number(getComputedStyle(e).opacity)));
    const spenti = await opaco("main .btn:disabled, main .inp:disabled:not(.fld-u>.inp), main .fld-u, main .choice input:disabled+span, main .chips input:disabled+span, main .sw, main .menu-v, main .viste a, main .casella, #b");
    assert.equal(spenti.length, 11);
    assert.deepEqual(spenti, Array(11).fill(spento), classi);
    for (const sel of ["#b", "#m"]) {
      await page.keyboard.press("Tab");
      await page.locator(sel).evaluate((e) => e.focus({ focusVisible: true }));
      await page.waitForTimeout(300);
      assert.deepEqual(await opaco(sel), [Math.max(0.7, spento)], sel);
      await page.evaluate(() => document.documentElement.style.setProperty("--spento", ".8"));
      assert.deepEqual(await opaco(sel), [0.8], sel);
      await page.evaluate(() => document.documentElement.style.removeProperty("--spento"));
    }
    await contesto.close();
  }
});

test("segni della scelta: contorno senza compatta, fondo in compatta; sopra e col fuoco si distingue", async () => {
  const menu = (ruolo, id) => `<div class="menu" role="${ruolo}" style="display:flex"><button type="button" class="menu-v" id="${id}-a">Uno</button><button type="button" class="menu-v" id="${id}-b" aria-current="true">Due</button></div>`;
  const html = menu("menu", "m") + menu("group", "g") + ["", "checked", "disabled", "checked disabled"].map((a, i) => `<label class="opt" id="o${i}"><input type="checkbox" ${a}><span><strong>T</strong></span></label>`).join("");
  const ANELLO = `${INCHIOSTRO} 0px 0px 0px 2px inset`, GRIGIO_ANELLO = `${GRIGIO} 0px 0px 0px 2px inset`;
  for (const [classi, attese] of [
    ["", { voce: [ANELLO, TRASPARENTE], opt: [[VELO, "none"], [BIANCO, ANELLO], [VELO, "none"], [VELO, GRIGIO_ANELLO]], sopra: VELO, optSopra: TASTO }],
    ["compatta", { voce: ["none", TASTO], opt: [[TRASPARENTE, "none"], [TASTO, "none"], [TRASPARENTE, "none"], [VELO, "none"]], sopra: null, optSopra: VELO }],
  ]) {
    const { page, contesto } = await pagina(1440, classi, html);
    const fondo = async (sel) => (await stile(page, sel, ["backgroundColor"]))[0];
    assert.deepEqual(await stile(page, "#m-b", ["boxShadow", "backgroundColor"]), attese.voce, classi);
    assert.equal((await stile(page, "#m-b", ["fontWeight"]))[0], classi ? String(TOKEN["voce-scelta-peso"].$value) : "400", classi);
    for (let i = 0; i < 4; i++) assert.deepEqual(await stile(page, `#o${i}`, ["backgroundColor", "boxShadow"]), attese.opt[i], `${classi} opt ${i}`);
    const forte = attese.sopra ?? await colore(page, TASTO_SOPRA);
    await page.locator("#m-b").focus();
    assert.equal(await fondo("#m-b"), forte, `${classi}: la scelta col fuoco`);
    await page.locator("#m-a").focus();
    assert.deepEqual([await fondo("#m-a"), await fondo("#m-b")], [VELO, attese.voce[1]], `${classi}: un'altra col fuoco`);
    await page.locator("#g-b").hover();
    assert.equal(await fondo("#g-b"), forte, `${classi}: la scelta col mouse sopra`);
    await page.locator("#o0").hover();
    await page.waitForTimeout(300);
    assert.equal(await fondo("#o0"), attese.optSopra, `${classi}: opzione col mouse sopra`);
    await contesto.close();
  }
});

test("menu e riquadro: fondo pieno, senza sfocatura", async () => {
  const { page, contesto } = await pagina(1440, "", `<div class="menu" id="m" style="display:flex"><button type="button" class="menu-v">a</button></div><div class="riquadro" id="r">b</div>`);
  for (const sel of ["#m", "#r"]) assert.deepEqual(await stile(page, sel, ["backgroundColor", "backdropFilter"]), [BIANCO, "none"], sel);
  await contesto.close();
});

test("btn nudo: senza fondo a riposo, il fondo di sempre sopra e alla pressione; gli stati restano", async () => {
  const html = `<p>${nudo("a", "ib piccolo", ic("pencil"), 'aria-label="Modifica"')}${nudo("acceso", "", "Acceso", 'aria-pressed="true"')}${nudo("armato", "conferma", "Sì")}${nudo("spento", "", "Spento", "disabled")}${nudo("via", "pericolo", "Elimina")}${nudo("attesa", "", "Invio", 'aria-busy="true"')}</p>`;
  for (const [larghezza, classi, lato] of [[1440, "", 36], [1440, "compatta", tk("pulsante-piccolo-altezza")], [390, "compatta", 44]]) {
    const { page, contesto } = await pagina(larghezza, classi, html);
    const dove = `${larghezza} «${classi}»`, fondo = async (id) => (await stile(page, `#${id}`, ["backgroundColor"]))[0];
    assert.equal(await alto(page, "#a"), lato, dove);
    for (const id of ["a", "spento", "via", "attesa"]) assert.equal(await fondo(id), TRASPARENTE, `${dove} ${id}`);
    assert.deepEqual([await fondo("acceso"), await fondo("armato")], [BIANCO, INCHIOSTRO], dove);
    assert.equal((await stile(page, "#spento", ["opacity"]))[0], String(classi ? tk("spento") : 0.4));
    const premi = async (id) => {
      const q = await page.locator(`#${id}`).boundingBox(), punto = { x: q.x + q.width / 2, y: q.y + q.height / 2 };
      if (larghezza < 760) { // col dito non c'è il passaggio sopra: si forza :active
        const cdp = await contesto.newCDPSession(page);
        await cdp.send("DOM.enable");
        await cdp.send("CSS.enable");
        const { root } = await cdp.send("DOM.getDocument");
        const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: `#${id}` });
        await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["active"] });
      } else {
        await page.mouse.move(punto.x, punto.y);
        await page.waitForTimeout(300);
        if (id === "a") assert.equal(await fondo(id), await colore(page, TASTO_SOPRA), `${dove} sopra`);
        await page.mouse.down();
      }
      await page.waitForTimeout(400);
      return fondo(id);
    };
    assert.equal(await premi("a"), larghezza < 760 ? TASTO : await colore(page, TASTO_SOPRA), `${dove} premuto`);
    if (larghezza >= 760) {
      await page.mouse.up();
      assert.equal(await premi("via"), await colore(page, "--errore"), `${dove} pericolo premuto`);
    }
    await contesto.close();
  }
});

test("tendina nuda: larga quanto la parola, allineata alla colonna, senza fondo; errore e spento si vedono", async () => {
  const html = `<div style="width:400px"><p id="colonna">HHHH</p>${tendina("s")}${tendina("e", 'aria-invalid="true"')}${tendina("d", "disabled")}</div>`;
  for (const [larghezza, classi, lato] of [[1440, "", 36], [1440, "compatta", tk("pulsante-piccolo-altezza")], [390, "compatta", 44]]) {
    const { page, contesto } = await pagina(larghezza, classi, html);
    const dove = `${larghezza} «${classi}»`;
    const [w, h, rientro] = await page.locator("#s").evaluate((e) => [e.offsetWidth, e.offsetHeight, e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft) - document.getElementById("colonna").getBoundingClientRect().left]);
    assert.ok(w >= 44 && w < 140, `${dove} larga ${w}`);
    assert.deepEqual([h, rientro], [lato, 0], dove);
    assert.deepEqual(await stile(page, "#s", ["backgroundColor", "backgroundPositionX"]), [TRASPARENTE, "calc(100% - 4px)"], dove);
    assert.notEqual((await stile(page, "#e", ["backgroundColor"]))[0], TRASPARENTE);
    assert.notEqual((await stile(page, "#e", ["boxShadow"]))[0], "none");
    assert.equal((await stile(page, "#d", ["opacity"]))[0], String(classi ? tk("spento") : 0.4));
    if (larghezza >= 760) {
      await page.locator("#s").hover();
      assert.equal((await stile(page, "#s", ["backgroundColor"]))[0], TASTO, `${dove} sopra`);
      await page.locator("#e").hover();
      assert.notEqual((await stile(page, "#e", ["backgroundColor"]))[0], TASTO, "l'errore resta");
    }
    await contesto.close();
  }
});

test("tabella coi comandi nudi: la riga non cresce, e nome e tendina stanno sulla stessa linea", async () => {
  const nome = (dentro) => `<th scope="row">${dentro}</th>`;
  const comandi = `<td class="n">10</td><td>${tendina("")}</td><td>${nudo("", "ib piccolo", ic("pencil"), 'aria-label="Modifica"')}</td>`;
  const segno = `<span style="display:flex;align-items:center;gap:8px"><i style="width:12px;height:12px;background:red"></i>HHHH</span>`;
  const html = `<div class="card"><div class="tab-w"><table class="tab"><thead><tr><th scope="col">Voce</th></tr></thead><tbody><tr id="liscia">${nome("HHHH")}${comandi}</tr><tr id="segnata">${nome(segno)}${comandi}</tr><tr id="testo">${nome("HHHH")}<td class="n">1</td><td>a</td><td>b</td></tr></tbody></table></div></div>`;
  for (const [larghezza, classi, riga] of [[1440, "", 53], [1440, "compatta", tk("tabella-altezza") + 1], [390, "compatta", 49], [1440, "grande", null]]) {
    const { page, contesto } = await pagina(larghezza, classi, html, { deviceScaleFactor: 4 });
    const attesa = riga ?? await alto(page, "#testo"), dove = `${larghezza} «${classi}»`;
    for (const id of ["liscia", "segnata"]) {
      assert.equal(await alto(page, `#${id}`), attesa, `${dove} ${id}`);
      // le righe d'inchiostro della stessa parola nel nome e nella tendina
      const tr = page.locator(`#${id}`);
      const xs = await tr.evaluate((tr) => {
        const q = tr.getBoundingClientRect(), r = document.createRange();
        r.selectNodeContents((tr.querySelector("th span") ?? tr.cells[0]).lastChild);
        const n = r.getBoundingClientRect(), s = tr.querySelector("select"), da = s.getBoundingClientRect().left - q.left + parseFloat(getComputedStyle(s).paddingLeft);
        return [[n.left - q.left, n.right - q.left], [da, da + n.width]].map((v) => v.map(Math.round));
      });
      const [a, b] = await page.evaluate(async ([png, xs]) => {
        const i = new Image();
        i.src = "data:image/png;base64," + png;
        await i.decode();
        const c = document.createElement("canvas");
        [c.width, c.height] = [i.width, i.height];
        const g = c.getContext("2d");
        g.drawImage(i, 0, 0);
        return xs.map(([da, a]) => {
          const d = g.getImageData(da * 4, 6, (a - da) * 4, i.height - 12), y = [];
          for (let k = 0; k < d.data.length; k += 4) if (d.data[k] < 120 && d.data[k + 2] < 120) y.push(Math.floor(k / 4 / d.width));
          return [Math.min(...y), Math.max(...y)];
        });
      }, [(await tr.screenshot()).toString("base64"), xs]);
      assert.ok(Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1, `${dove} ${id}: nome ${a}, tendina ${b} (quarti di px)`);
    }
    await contesto.close();
  }
});

test("casella e pallino: controllo sulla prima riga, tutta la riga si tocca, in pila senza spazio, frecce e colori forzati", async () => {
  const c = (id, tipo, testo, altro = "") => `<label class="casella" id="${id}"><input type="${tipo}" name="${tipo}" ${altro}><span>${testo}</span></label>`;
  const html = `<div style="width:240px">${c("lunga", "checkbox", "Un testo lungo che va a capo su più di una riga di sicuro")}${c("r1", "radio", "Uno", "checked")}${c("r2", "radio", "Due")}${c("spenta", "checkbox", "Spenta", "disabled")}</div>
    <div class="riquadro">${c("p1", "checkbox", "a")}${c("p2", "checkbox", "b")}</div>`;
  for (const [larghezza, classi] of [[1440, "compatta"], [390, ""]]) {
    const { page, contesto } = await pagina(larghezza, classi, html);
    const scarto = await page.locator("#lunga").evaluate((l) => {
      const r = document.createRange();
      r.selectNodeContents(l.querySelector("span"));
      const righe = r.getClientRects(), i = l.querySelector("input").getBoundingClientRect();
      return [righe.length > 1, Math.abs(i.top + i.height / 2 - righe[0].top - righe[0].height / 2)];
    });
    assert.ok(scarto[0] && scarto[1] <= 1, `${classi}: controllo fuori dalla prima riga (${scarto})`);
    assert.equal(await page.evaluate(() => p2.getBoundingClientRect().top - p1.getBoundingClientRect().bottom), 0, "in pila");
    assert.deepEqual(await stile(page, "#lunga", ["backgroundColor", "boxShadow", "borderTopStyle"]), [TRASPARENTE, "none", "none"]);
    const q = await page.locator("#lunga").boundingBox();
    await page.mouse.click(q.x + q.width - 3, q.y + q.height - 3);
    assert.equal(await page.locator("#lunga input").isChecked(), true, "l'angolo della riga");
    await page.locator("#r1 input").focus();
    await page.keyboard.press("ArrowDown");
    assert.deepEqual(await page.evaluate(() => [r2.querySelector("input").hasAttribute("data-anello"), getComputedStyle(r2).outlineStyle]), [true, "solid"]);
    assert.ok(parseFloat((await stile(page, "#r2 input", ["scrollMarginTop"]))[0]) > 0);
    await page.emulateMedia({ forcedColors: "active" });
    assert.deepEqual(await stile(page, "#spenta", ["opacity"]), ["1"]);
    assert.notEqual((await stile(page, "#spenta", ["color"]))[0], (await stile(page, "#r2", ["color"]))[0], "spenta in grigio di sistema");
    await contesto.close();
  }
});

test("un comando nudo dentro un form nella cella non alza la riga", async () => {
  const c = nudo("", "ib piccolo", ic("pencil"), 'aria-label="Modifica"');
  const html = `<div class="card"><div class="tab-w"><table class="tab"><tbody><tr><th scope="row">Uno</th><td>a</td></tr><tr id="r"><th scope="row">HHHH</th><td><form method="post">${c}</form></td></tr></tbody></table></div></div>`;
  for (const [classi, attesa] of [["", 53], ["compatta", tk("tabella-altezza") + 1]]) {
    const { page, contesto } = await pagina(1440, classi, html);
    assert.equal(await alto(page, "#r"), attesa, classi);
    await contesto.close();
  }
});

test("voce di menu scelta che toglie qualcosa: premuta resta rossa", async () => {
  for (const classi of ["", "compatta"]) {
    const { page, contesto } = await pagina(1440, classi, `<div class="menu" style="display:flex"><button type="button" class="menu-v pericolo" id="v" aria-current="true">Elimina</button></div>`);
    await page.locator("#v").hover();
    await page.mouse.down();
    assert.equal((await stile(page, "#v", ["backgroundColor"]))[0], await colore(page, "--errore"), classi);
    await contesto.close();
  }
});

test("l'avviso breve resta una pillola", async () => {
  for (const classi of ["", "compatta"]) {
    const { page, contesto } = await pagina(1440, classi, `<div class="toast" id="t">Fatto</div>`);
    assert.equal((await stile(page, "#t", ["borderTopLeftRadius"]))[0], "22px", classi);
    await contesto.close();
  }
});
