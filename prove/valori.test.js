// I valori vengono tutti dai token.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const { RADICE, PAGINE } = require("./aiuto");

const python = (...args) => execFileSync("python3", args, { cwd: RADICE, stdio: "pipe" });

test("tema.css e DESIGN.md vengono da tokens.json", () => {
  python("strumenti/genera.py", "tokens.json", "--css", "pindot/tema.css", "--design", "DESIGN.md", "--controlla");
});

for (const cartella of ["pindot", "campionario"]) {
  test(`${cartella}: nessun valore fuori dai token`, () => {
    python("strumenti/misura.py", cartella, "--token", "tokens.json", "--severo", "--out", path.join(os.tmpdir(), `misure-${cartella}-${process.pid}.html`));
  });
}

// misura.py --severo non ferma i colori: questi due controlli sì.
const senzaCommenti = (f) => fs.readFileSync(path.join(RADICE, f), "utf8").replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "");
const file = (cartella, tipi) => fs.readdirSync(path.join(RADICE, cartella), { recursive: true })
  .filter((f) => tipi.test(f)).map((f) => `${cartella}/${f}`);
const stili = (html) => [...html.matchAll(/style=(["'])(.*?)\1|<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[2] ?? m[3]).join(";\n");

test("nessun colore scritto a mano (fuori da tema.css)", () => {
  const colore = /(?:#|%23)[0-9a-f]{3,8}\b|(?<![\w-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|(?<![\w-])(white|black|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver)(?![\w-])/gi;
  const testi = [
    ...[...file("pindot", /\.css$/), ...file("campionario", /\.css$/)].filter((f) => f !== "pindot/tema.css").map((f) => [f, senzaCommenti(f)]),
    ...PAGINE.map((f) => [f, stili(senzaCommenti(f))]),
  ];
  assert.ok(testi.length >= 4);
  // le eccezioni sono due data URI, dove var() non entra, ognuno una volta e coi colori dei token: la freccia delle tendine (grigio)
  // e la spunta delle miniature (filo e segno color superficie, tondo inchiostro)
  const token = (n) => senzaCommenti("pindot/tema.css").match(new RegExp(`--colore-${n}: #([0-9a-f]{3,6});`, "i"))[1];
  const bianco = token("superficie").replace(/^(.)\1(.)\2(.)\3$/, "$1$2$3");
  assert.deepEqual(testi.flatMap(([f, t]) => (t.match(colore) || []).map((c) => `${f}: ${c}`)),
    [token("grigio"), bianco, token("inchiostro")].map((c) => `pindot/pindot.css: %23${c}`));
});

test("ogni :hover sta dentro (hover:hover) and (pointer:fine): dopo un tocco non resta attaccato", () => {
  const sopra = [], fuori = [];
  senzaCommenti("pindot/pindot.css").split(/([{}])/).reduce((testo, x) => {
    if (x === "}") sopra.pop();
    else if (x === "{") {
      const regola = testo.split(";").pop().trim();
      if (!regola.startsWith("@") && !sopra.some((s) => /\(hover:\s*hover\) and \(pointer:\s*fine\)/.test(s))) fuori.push(...regola.match(/[^\s,]*:hover/g) || []);
      sopra.push(regola);
    }
    return x;
  }, "");
  // le due eccezioni: ripetono lo stato «conferma», che non deve cambiare passandoci sopra
  assert.deepEqual(fuori, [".btn.conferma:hover", ".btn.pericolo.conferma:hover"]);
});

test("ogni var(--x) usata è definita", () => {
  const leggi = (cartella) => file(cartella, /\.(css|html|js|svg)$/).map((f) => [f, senzaCommenti(f)]);
  const definite = (testi) => new Set(testi.flatMap(([, t]) => [...t.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])));
  const libreria = leggi("pindot");
  // la libreria deve bastare a se stessa; il campionario può usare le sue e quelle della libreria
  for (const [testi, note] of [[libreria, definite(libreria)], [leggi("campionario"), definite([...libreria, ...leggi("campionario")])]]) {
    assert.deepEqual(testi.flatMap(([f, t]) => [...t.matchAll(/var\(\s*(--[\w-]+)/g)].filter((m) => !note.has(m[1])).map((m) => `${f}: ${m[1]}`)), []);
  }
});

test("misura.py --severo ignora i commenti CSS anche su più righe", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "misura-comm-"));
  try {
    fs.writeFileSync(path.join(dir, "esempio.css"), "/* height: 37px;\n   background: #ff0000; !important\n   @media (max-width: 666px) {} */\n.a { color: var(--inchiostro); }\n");
    python("strumenti/misura.py", dir, "--token", "tokens.json", "--severo", "--json");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
