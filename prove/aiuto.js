// Server statico minimo, browser e misure comuni alle prove. Playwright non si installa: c'è già (o PW=percorso).
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const RADICE = path.resolve(__dirname, "..");
const TIPI = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const LARGHEZZE = [360, 390, 900, 1440];
const PEZZI = fs.readdirSync(path.join(RADICE, "campionario/pezzi")).filter((f) => f.endsWith(".html")).map((f) => `campionario/pezzi/${f}`);
const PAGINE = ["campionario/index.html", ...PEZZI];

async function avvia() {
  const server = http.createServer((req, res) => {
    let file;
    try { file = path.join(RADICE, decodeURIComponent(new URL(req.url, "http://x").pathname)); } catch { res.writeHead(400).end(); return; }
    if (!file.startsWith(RADICE + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, dati) => {
      if (err) { res.writeHead(404).end(); return; }
      res.writeHead(200, { "content-type": TIPI[path.extname(file)] || "text/plain" }).end(dati);
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const { chromium } = require(process.env.PW || "playwright");
  let browser;
  try { browser = await chromium.launch(); } catch (e) { server.close(); throw e; }
  return {
    browser,
    url: (p) => `http://127.0.0.1:${server.address().port}/${p}`,
    chiudi: async () => { await browser.close(); server.close(); },
  };
}

// Come Safari e Firefox col dito: due tocchi rapidi danno due clic con detail 1 (Chromium conta 1 e poi 2),
// e il motore di Safari dichiara «mouse» il clic nato da un tocco.
const senzaConteggio = (page) => page.evaluate(() => {
  const nativo = Object.getOwnPropertyDescriptor(UIEvent.prototype, "detail").get;
  Object.defineProperty(UIEvent.prototype, "detail", { configurable: true, get() { return Math.min(nativo.call(this), 1); } });
  const mezzo = Object.getOwnPropertyDescriptor(PointerEvent.prototype, "pointerType").get;
  Object.defineProperty(PointerEvent.prototype, "pointerType", { configurable: true, get() { return this.type === "click" ? "mouse" : mezzo.call(this); } });
});

// Sotto i 760 px si usa il dito.
function misure(larghezza, altro = {}) {
  const dito = larghezza < 760;
  return { viewport: { width: larghezza, height: 844 }, hasTouch: dito, isMobile: dito, ...altro };
}

// Apre una pagina, raccoglie errori e file mancanti, carica i quadri pigri e aspetta che abbiano la loro altezza.
async function apri(browser, url, opzioni) {
  const { prima, ...resto } = opzioni;
  const contesto = await browser.newContext(resto);
  if (prima) await prima(contesto);
  const page = await contesto.newPage();
  const errori = [];
  page.on("console", (m) => { if (m.type() === "error") errori.push(m.text()); });
  page.on("pageerror", (e) => errori.push(e.message));
  page.on("response", (r) => { if (r.status() >= 400) errori.push(`${r.status()} ${r.url()}`); });
  page.on("requestfailed", (r) => { if (r.failure().errorText !== "net::ERR_ABORTED") errori.push(`${r.failure().errorText} ${r.url()}`); });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  for (const quadro of await page.locator("iframe").all()) {
    await quadro.scrollIntoViewIfNeeded();
    if (opzioni.javaScriptEnabled !== false) await page.waitForFunction((f) => f.dataset.pronto, await quadro.elementHandle());
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(150);
  return { page, contesto, errori };
}

// dito vero: tocco tenuto, con gli stessi eventi di un telefono. Si appoggia a 20 px dal bordo sinistro di `dove`, a metà altezza
async function dito(contesto, page, dove) {
  const cdp = await contesto.newCDPSession(page);
  const b = await page.locator(dove).boundingBox();
  const p = { x: Math.round(b.x + 20), y: Math.round(b.y + b.height / 2) };
  const manda = (type, q, timestamp) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: q ? [q] : [], timestamp });
  // il browser consegna i movimenti al disegno: senza aspettarlo la pagina non li ha ancora visti
  const disegno = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const d = {
    giu: () => manda("touchStart", p),
    muovi: async (dy, dx = 0) => { await manda("touchMove", { x: p.x + dx, y: p.y + dy }); await disegno(); },
    su: async () => { await manda("touchEnd"); await disegno(); },
    // giù, un passo ogni `ms` (0: uno strappo), la sosta col dito fermo, su (o il gesto se lo prende il sistema).
    // `orari`: l'ora degli eventi è scritta, `ms` esatti l'uno dall'altro anche a macchina carica
    trascina: async (passi, { ms = 30, sosta = 0, annulla = false, orari = false } = {}) => {
      let ora = Date.now() / 1000 - 0.4; // le ore contano da quando la pagina è nata
      const quando = () => (orari ? (ora += ms / 1000) : undefined);
      await manda("touchStart", p, quando());
      for (const y of passi) { await manda("touchMove", { x: p.x, y: p.y + y }, quando()); if (ms && !orari) await page.waitForTimeout(ms); }
      await page.waitForTimeout(sosta);
      if (orari) ora += sosta / 1000;
      await manda(annulla ? "touchCancel" : "touchEnd", undefined, quando());
      await disegno();
    },
  };
  return d;
}

// eseguita nella pagina: contrasti, bersagli, scorrimento di lato. Anche con una finestra o un menu aperti
function esamina(dito) {
  const colore = (s) => {
    const n = s.match(/-?[\d.]+(e-?\d+)?/g).map(Number);
    if (s.startsWith("color(srgb")) return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1];
    if (s.startsWith("rgb")) return [n[0], n[1], n[2], n[3] ?? 1];
    throw new Error("colore non letto: " + s);
  };
  const sopra = (c, sotto) => [0, 1, 2].map((i) => c[i] * c[3] + sotto[i] * (1 - c[3]));
  const fondo = (el) => {
    const strati = [];
    for (let e = el; e; e = e.parentElement) strati.push(colore(getComputedStyle(e).backgroundColor));
    return strati.reverse().reduce((s, c) => sopra(c, s), [255, 255, 255]);
  };
  const luce = (c) => [0.2126, 0.7152, 0.0722].reduce((s, k, i) => {
    const v = c[i] / 255;
    return s + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
  const visibile = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const nome = (el) => `${el.tagName.toLowerCase()}.${el.className} «${el.textContent.trim().slice(0, 30)}»`;

  const contrasti = [];
  let testi = 0;
  const giro = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (giro.nextNode()) {
    const el = giro.currentNode.parentElement;
    if (!giro.currentNode.textContent.trim() || !visibile(el) || el.closest(".sr, iframe, script")) continue;
    testi++;
    const s = getComputedStyle(el);
    const sotto = fondo(el);
    const [a, b] = [luce(sopra(colore(s.color), sotto)), luce(sotto)];
    const rapporto = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const px = parseFloat(s.fontSize);
    const soglia = px >= 24 || (px >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5;
    if (rapporto < soglia) contrasti.push(`${nome(el)} ${rapporto.toFixed(2)}`);
  }

  const piccoli = [];
  if (dito) {
    for (const el of document.querySelectorAll("a, button, input, select, textarea, summary, label")) {
      if (!visibile(el)) continue;
      if (el.tagName === "LABEL" && !el.querySelector("input")) continue;
      if (el.tagName === "INPUT" && el.closest("label")) continue; // il bersaglio è l'etichetta
      const frase = el.tagName === "A" && el.closest("p, li");
      if (frase && frase.textContent.trim() !== el.textContent.trim()) continue; // collegamento dentro una frase
      const r = (el.matches(".riga-link") ? el.closest(".drow, .srow") : el).getBoundingClientRect(); // il collegamento steso si tocca su tutta la riga
      if (r.width < 43.9 || r.height < 43.9) piccoli.push(`${nome(el)} ${r.width.toFixed(0)}×${r.height.toFixed(0)}`);
    }
  }

  return {
    largo: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth),
    jost: [...document.fonts].some((f) => f.family.replaceAll('"', "") === "Jost" && f.status === "loaded"),
    testi, contrasti, piccoli,
  };
}

module.exports = { RADICE, LARGHEZZE, PEZZI, PAGINE, avvia, misure, apri, dito, esamina, senzaConteggio };
