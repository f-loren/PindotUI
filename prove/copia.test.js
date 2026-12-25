// strumenti/copia.sh: copia la libreria in un'app e non pesta una copia ritoccata.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RADICE = path.resolve(__dirname, "..");
const COPIA = path.join(RADICE, "strumenti/copia.sh");

let base, numero = 0;
test.before(() => { base = fs.mkdtempSync(path.join(os.tmpdir(), "copia-")); });
test.after(() => { fs.rmSync(base, { recursive: true, force: true }); });

const scrivi = (file, testo) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, testo); };
const file = (cartella) => fs.readdirSync(cartella, { recursive: true })
  .filter((f) => !fs.lstatSync(path.join(cartella, f)).isDirectory()).sort();
// ogni file col suo contenuto, byte per byte
const foto = (cartella) => Object.fromEntries(file(cartella).map((f) => [f, fs.readFileSync(path.join(cartella, f), "base64")]));
const copia = (script, args, opzioni = {}) => spawnSync("bash", [script, ...args], { encoding: "utf8", ...opzioni });
const riesce = (script, app) => { const r = copia(script, [app]); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const controlla = (meta) => {
  const r = spawnSync("shasum", ["-a", "256", "-c", "IMPRONTE"], { cwd: meta, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
};

// una libreria finta con lo script vero, e un'app vuota col nome con gli spazi
function banco() {
  const qui = path.join(base, `banco ${++numero}`);
  const libreria = path.join(qui, "libreria");
  const lib = path.join(libreria, "pindot");
  scrivi(path.join(libreria, "strumenti/copia.sh"), fs.readFileSync(COPIA, "utf8"));
  scrivi(path.join(lib, "VERSIONE"), "1\n\nPrima.\n");
  scrivi(path.join(lib, "pindot.css"), "a {}\n");
  scrivi(path.join(lib, "vecchio.js"), "1;\n");
  scrivi(path.join(lib, ".gitattributes"), "* -text\n");
  scrivi(path.join(lib, "sotto/con spazi.txt"), "x\n");
  const app = path.join(qui, "Mia app", "web");
  fs.mkdirSync(app, { recursive: true });
  return { script: path.join(libreria, "strumenti/copia.sh"), libreria, lib, app, meta: path.join(app, "pindot") };
}

test("copia nuova della libreria vera, da un'altra cartella e in un percorso con spazi", () => {
  const app = path.join(base, "Disco esterno", "Mia app", "web");
  fs.mkdirSync(app, { recursive: true });
  const r = copia(COPIA, ["web"], { cwd: path.dirname(app) });
  assert.equal(r.status, 0, r.stderr);
  const meta = path.join(app, "pindot");
  const attesi = foto(path.join(RADICE, "pindot"));
  delete attesi[".DS_Store"];
  const copiati = foto(meta);
  delete copiati.IMPRONTE;
  assert.deepEqual(copiati, attesi);
  controlla(meta);
  const righe = fs.readFileSync(path.join(meta, "IMPRONTE"), "utf8").trim().split("\n").map((l) => l.slice(66));
  assert.deepEqual(righe, Object.keys(attesi).sort());
  assert.match(r.stdout, /versione \d{4}\.\d+\.\d+/);
  assert.doesNotMatch(r.stdout, /Prima c'era/);
  assert.deepEqual(fs.readdirSync(app), ["pindot"]);
  // leggibile come una cartella qualunque, non solo da chi ha copiato
  assert.equal(fs.statSync(meta).mode & 0o777, fs.statSync(app).mode & 0o777);
});

test("aggiornamento: la copia si sostituisce tutta, .DS_Store si ignora e non si copia", () => {
  const { script, lib, app, meta } = banco();
  scrivi(path.join(lib, ".DS_Store"), "mac");
  riesce(script, app);
  assert.ok(!fs.existsSync(path.join(meta, ".DS_Store")));
  assert.doesNotMatch(riesce(script, app), /novità/);
  scrivi(path.join(meta, ".DS_Store"), "mac");
  scrivi(path.join(meta, "sotto/.DS_Store"), "mac");
  scrivi(path.join(meta, "._VERSIONE"), "mac");
  fs.rmSync(path.join(lib, "vecchio.js"));
  scrivi(path.join(lib, "VERSIONE"), "2\n\nSeconda.\n");
  const uscita = riesce(script, app);
  assert.match(uscita, /versione 2 /);
  assert.match(uscita, /Prima c'era la versione 1\n/);
  assert.match(uscita, /novità/);
  assert.deepEqual(file(meta), [".gitattributes", "IMPRONTE", "VERSIONE", "pindot.css", "sotto/con spazi.txt"]);
  controlla(meta);
  assert.deepEqual(fs.readdirSync(app), ["pindot"]);
});

for (const [nome, tocca, atteso] of [
  ["file cambiato", (m) => fs.appendFileSync(path.join(m, "pindot.css"), "b {}\n"), /cambiato: pindot\.css/],
  ["file aggiunto", (m) => scrivi(path.join(m, "sotto/.mio"), "x"), /aggiunto: sotto\/\.mio/],
  ["file tolto", (m) => fs.rmSync(path.join(m, "sotto/con spazi.txt")), /tolto: sotto\/con spazi\.txt/],
  ["collegamento aggiunto", (m) => fs.symlinkSync("non-esiste", path.join(m, "scorciatoia")), /collegamento: scorciatoia/],
  ["IMPRONTE mancante", (m) => fs.rmSync(path.join(m, "IMPRONTE")), /manca IMPRONTE[\s\S]*pindot\.css/],
  ["IMPRONTE vuoto", (m) => fs.writeFileSync(path.join(m, "IMPRONTE"), ""), /aggiunto: pindot\.css/],
]) {
  test(`si ferma e non scrive nulla: ${nome}`, () => {
    const { script, lib, app, meta } = banco();
    riesce(script, app);
    scrivi(path.join(lib, "pindot.css"), "nuovo {}\n");
    tocca(meta);
    const prima = file(meta).filter((f) => !fs.lstatSync(path.join(meta, f)).isSymbolicLink());
    const contenuti = () => prima.map((f) => fs.readFileSync(path.join(meta, f), "base64"));
    const [nomi, byte] = [file(meta), contenuti()];
    const r = copia(script, [app]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, atteso);
    assert.deepEqual([file(meta), contenuti()], [nomi, byte]);
    assert.deepEqual(fs.readdirSync(app), ["pindot"]);
  });
}

// un comando finto davanti nel PATH, per fermare la copia a metà
for (const [nome, comando, finto] of [
  ["mentre si prepara la nuova", "cp", 'mkdir "$3"; exit 1'],
  ["nello scambio, a vecchia già spostata", "mv", 'case "$2" in */nuova) exit 1;; esac; exec /bin/mv "$@"'],
]) {
  test(`interrotta ${nome}: resta la copia di prima`, () => {
    const { script, lib, app, meta } = banco();
    riesce(script, app);
    scrivi(path.join(lib, "pindot.css"), "nuovo {}\n");
    const finti = path.join(path.dirname(script), "finti");
    scrivi(path.join(finti, comando), `#!/bin/sh\n${finto}\n`);
    fs.chmodSync(path.join(finti, comando), 0o755);
    const prima = foto(meta);
    const r = copia(script, [app], { env: { ...process.env, PATH: `${finti}:${process.env.PATH}` } });
    assert.notEqual(r.status, 0);
    assert.deepEqual(foto(meta), prima);
    assert.deepEqual(fs.readdirSync(app), ["pindot"]);
  });
}

test("senza argomento, con la cartella che non c'è o con due: spiega l'uso", () => {
  const { script, app } = banco();
  for (const args of [[], [path.join(app, "non c'è")], [app, app]]) {
    const r = copia(script, args);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Uso: strumenti\/copia\.sh <cartella/);
  }
  assert.deepEqual(fs.readdirSync(app), []);
});

test("rifiuta la libreria stessa e ciò che ci sta dentro", () => {
  const { script, libreria, lib } = banco();
  // con IMPRONTE giuste il controllo sulla copia passerebbe: deve fermarsi prima
  const impronte = spawnSync("bash", ["-c", "find . -type f | sed 's|^\\./||' | while read -r f; do shasum -a 256 \"$f\"; done"], { cwd: lib, encoding: "utf8" });
  scrivi(path.join(lib, "IMPRONTE"), impronte.stdout);
  const prima = foto(libreria);
  for (const app of [libreria, lib, path.join(lib, "sotto")]) {
    const r = copia(script, [app]);
    assert.notEqual(r.status, 0, app);
    assert.match(r.stderr, /libreria stessa/);
    assert.deepEqual(foto(libreria), prima);
  }
});

test("rifiuta <cartella>/pindot collegamento simbolico", () => {
  const { script, app, meta } = banco();
  const altrove = path.join(app, "..", "altrove");
  fs.mkdirSync(altrove);
  riesce(script, altrove);
  fs.symlinkSync(path.join(altrove, "pindot"), meta);
  const r = copia(script, [app]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /collegamento simbolico/);
  assert.ok(fs.lstatSync(meta).isSymbolicLink());
});
