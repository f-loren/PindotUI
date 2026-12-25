#!/usr/bin/env node
// Giro delle schermate vive di una web app: scatti per scena e controlli che leggendo il codice non si vedono.
// Uso: node scatta.js http://127.0.0.1:8080 [--rotte rotte.txt] [--giro] [--entra /prova/entra?u=x] [--stato stato.json]
//      [--scene 390,1440,...] [--dati nome=http://127.0.0.1:8081] [--token docs/tokens.json] [--salta REGEX] [--max 100] [--out cartella]
// Serve Playwright (require('playwright')).
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PW || 'playwright');

const SCENE = {
  '390': { w: 390, h: 844, tocco: true },
  '1440': { w: 1440, h: 900 },
  '390-scuro': { w: 390, h: 844, tocco: true, scuro: true },
  '390-ridotto': { w: 390, h: 844, tocco: true, ridotto: true },
  '1440-grande': { w: 720, h: 450, dsf: 2 }, // zoom al 200%: stesso schermo, metà dei px CSS
};
// link che cambiano lo stato (uscire, cancellare) o che non sono pagine: il giro non li apre, nemmeno nella query
const SALTA = /(^|[/?&=_.-])((log|sign)[-_]?(out|off)|esci|exit|disconnett?i|elimina|cancella|rimuovi|svuota|archivia|delete|remove|destroy)([/?&=#_.-]|$)|\.(pdf|zip|ics|png|jpe?g|gif|webp|svg|woff2?|css|js|json|xlsx?|csv|txt)([?#]|$)/i;

function argomenti(argv) {
  const a = { base: null, rotte: null, giro: false, entra: null, stato: null, scene: Object.keys(SCENE), dati: [], token: null, rem: 16, salta: SALTA, max: 100, out: null };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => { if (i + 1 >= argv.length) throw new Error(k + ' vuole un valore'); return argv[++i]; };
    if (k === '--rotte') a.rotte = v();
    else if (k === '--giro') a.giro = true;
    else if (k === '--entra') a.entra = v();
    else if (k === '--stato') a.stato = v();
    else if (k === '--scene') a.scene = v().split(',');
    else if (k === '--dati') { const [n, u] = v().split(/=(.*)/); a.dati.push({ n, u }); }
    else if (k === '--token') a.token = v();
    else if (k === '--rem') a.rem = +v();
    else if (k === '--salta') a.salta = new RegExp(v(), 'i');
    else if (k === '--max') a.max = +v();
    else if (k === '--out') a.out = v();
    else if (!a.base && /^https?:\/\//.test(k)) a.base = k.replace(/\/$/, '');
    else throw new Error('opzione sconosciuta: ' + k);
  }
  if (!a.base) throw new Error('manca l\'indirizzo della app (http://…)');
  for (const s of a.scene) if (!SCENE[s]) throw new Error(`scena sconosciuta: ${s} (ci sono: ${Object.keys(SCENE).join(', ')})`);
  if (!a.rotte && !a.giro) a.giro = true;
  return a;
}

// rotte.txt: una per riga, «/percorso» o «nome /percorso»; # commento
function leggiRotte(file) {
  return fs.readFileSync(file, 'utf8').split('\n').map(r => r.replace(/#.*/, '').trim()).filter(Boolean)
    .map(r => { const p = r.split(/\s+/); return p.length > 1 ? [p[0], p[1]] : [nomeDi(p[0]), p[0]]; });
}
// due percorsi con lo stesso nome (/ e /home, /x e /x/) si sovrascriverebbero: il secondo prende -2
function nomiUnici(rotte) {
  const visti = new Set();
  return rotte.map(([n, u]) => { let m = n, i = 2; while (visti.has(m.toLowerCase())) m = `${n}-${i++}`; visti.add(m.toLowerCase()); return [m, u]; });
}
const nomeDi = u => (u.replace(/^\/|\/$|\.html?$/g, '').replace(/[^\w-]+/g, '_') || 'home').slice(0, 60);

// Misure della tabella delle classi dai token (DTCG); i riferimenti «{corpo.testo}» si risolvono.
function misureToken(file, rem = 16) {
  const J = JSON.parse(fs.readFileSync(file, 'utf8'));
  const val = (p, n = 0) => {
    let o = J; for (const k of p.split('.')) o = o && o[k];
    const v = o && o.$value; if (v == null) return null;
    const rif = /^\{(.+)\}$/.exec(v); if (rif && n < 5) return val(rif[1], n + 1);
    return /r?em$/.test(String(v).trim()) ? parseFloat(v) * rem : parseFloat(v);
  };
  const t = {};
  for (const c of ['pulsante', 'campo']) t[c] = { altezza: val(`classi.${c}.altezza`), dito: val(`classi.${c}.altezza-dito`), angolo: val(`classi.${c}.angolo`), corpo: val(`classi.${c}.corpo`) };
  t.tocco = val('tocco.minimo') || 44;
  return t;
}

// Gira nella pagina: dev'essere autosufficiente.
function controlli({ tocco, minimo, W }) {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0; };
  const sel = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const nome = e => {
    const lb = e.getAttribute('aria-labelledby'), id = e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`);
    return (e.getAttribute('aria-label') || (lb && lb.split(/\s+/).map(i => document.getElementById(i)?.innerText || '').join(' ')) || (id && id.innerText) ||
      e.closest('label')?.innerText || e.innerText || e.getAttribute('title') || e.getAttribute('placeholder') || (['submit', 'button', 'reset'].includes(e.type) && e.value) ||
      e.querySelector('img[alt]')?.alt || e.querySelector('svg title')?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  };
  // W è la larghezza della scena: col tocco e senza initial-scale il telefono allarga innerWidth fino al contenuto
  const o = {}, px = v => Math.round(parseFloat(v) * 10) / 10;
  const tutti = [...document.querySelectorAll('body *')].filter(vis);
  o.scorreDiLato = document.scrollingElement.scrollWidth > W + 1 ? document.scrollingElement.scrollWidth : 0;
  const inScorrevole = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).overflowX !== 'visible') return true; return false; };
  o.fuori = tutti.filter(e => e.getBoundingClientRect().right > W + 1 && !inScorrevole(e)).slice(0, 8).map(e => sel(e) + ' fino a ' + Math.round(e.getBoundingClientRect().right));
  const comandi = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],summary')].filter(vis);
  o.senzaNome = comandi.filter(e => !nome(e)).map(sel).slice(0, 15);
  o.piccoli = tocco ? comandi.filter(e => { const r = e.getBoundingClientRect(); return (r.height < minimo || r.width < minimo) && !(e.tagName === 'A' && getComputedStyle(e).display === 'inline'); })
    .map(e => { const r = e.getBoundingClientRect(); return `${sel(e)} «${nome(e)}» ${Math.round(r.width)}x${Math.round(r.height)}`; }) : [];
  const campi = [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),select,textarea')].filter(vis);
  o.campiSotto16 = tocco ? campi.filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).map(e => sel(e) + ' ' + getComputedStyle(e).fontSize) : [];
  o.immaginiRotte = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && vis(i)).map(i => i.getAttribute('src')).slice(0, 5);
  const testi = tutti.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
  const conta = a => a.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});
  o.corpi = conta(testi.map(e => px(getComputedStyle(e).fontSize) + '/' + getComputedStyle(e).fontWeight));
  o.tagliati = testi.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && e.clientWidth > 0).map(e => `${sel(e)} «${nome(e)}»`).slice(0, 10);
  // Font dichiarati con @font-face e usati, ma non caricati: leggendo il codice non si vede.
  const usate = new Set(testi.map(e => getComputedStyle(e).fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '')));
  const facce = [...document.fonts];
  o.fontNonCaricati = [...usate].filter(f => { const ff = facce.filter(x => x.family.replace(/^["']|["']$/g, '') === f); return ff.length && !ff.some(x => x.status === 'loaded'); });
  o.neriPieni = tutti.filter(e => { const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g); if (!c) return false; const [r, g, b, a = 1] = c.map(Number); return a > 0.9 && r + g + b < 160; }).length;
  o.sfondo = getComputedStyle(document.body).backgroundColor;
  o.animazioni = document.getAnimations().filter(a => a.playState === 'running' && (a.effect?.getTiming().duration || 0) > 50).length;
  const misura = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return { h: Math.round(r.height), angolo: px(s.borderTopLeftRadius), corpo: px(s.fontSize), cosa: sel(e) }; };
  o.classi = {
    pulsante: [...document.querySelectorAll('button,input[type=submit],input[type=button],input[type=reset],[role=button],a[class*=btn],a[class*=button],a[class*=puls]')].filter(vis).map(misura),
    campo: campi.filter(e => e.tagName !== 'TEXTAREA').map(misura),
  };
  return o;
}

// Errori: pagina dell'app con un ritorno, mai il testo grezzo del server.
async function paginaErrore(p, url) {
  let st = 0; try { const r = await p.goto(url, { waitUntil: 'load', timeout: 15000 }); st = r ? r.status() : 0; } catch (e) { st = 'errore ' + e.message.slice(0, 60); }
  const ritorno = await p.evaluate(() => document.querySelectorAll('a[href],button').length > 0).catch(() => false);
  return { url, st, ritorno };
}

async function giro(ctx, a, partenze) {
  const p = await ctx.newPage(), visti = new Set(), coda = partenze.map(r => [r[1], null]), rotte = [], rotti = [];
  while (coda.length && rotte.length < a.max) {
    const [grezzo, da] = coda.shift(), u = grezzo.split('#')[0]; if (visti.has(u)) continue; visti.add(u);
    try { const r = await p.goto(a.base + u, { waitUntil: 'load', timeout: 15000 }); if (!r || r.status() >= 400) { rotti.push({ url: u, st: r ? r.status() : 0, da }); continue; } }
    catch (e) { rotti.push({ url: u, st: 'errore ' + e.message.slice(0, 60), da }); continue; }
    rotte.push([nomeDi(u), u]);
    const link = await p.$$eval('a[href]', as => as.map(x => x.href)).catch(() => []);
    for (const h of link) {
      if (!h.startsWith(a.base + '/')) continue;
      const rel = h.slice(a.base.length).split('#')[0];
      if (!a.salta.test(rel) && !visti.has(rel)) coda.push([rel, u]);
    }
  }
  await p.close();
  return { rotte, rotti };
}

async function contesto(b, a, sc, base) {
  const ctx = await b.newContext({ viewport: { width: sc.w, height: sc.h }, deviceScaleFactor: sc.dsf || 1, isMobile: !!sc.tocco, hasTouch: !!sc.tocco,
    bypassCSP: true, colorScheme: sc.scuro ? 'dark' : 'light', reducedMotion: sc.ridotto ? 'reduce' : 'no-preference', storageState: a.stato || undefined });
  if (a.entra) { const p = await ctx.newPage(); await p.goto(base + a.entra, { waitUntil: 'load' }); await p.close(); }
  return ctx;
}

async function main() {
  const a = argomenti(process.argv.slice(2));
  const tok = a.token ? misureToken(a.token, a.rem) : null;
  const ora = new Date(), data = ora.toISOString().slice(0, 16).replace('T', '-').replace(':', '');
  const out = a.out || path.join('scatti', data);
  const scene = a.scene.map(n => ({ n, base: a.base, ...SCENE[n] })).concat(a.dati.map(d => ({ n: '390-' + d.n, base: d.u.replace(/\/$/, ''), ...SCENE['390'] })));
  const b = await chromium.launch();
  try {
    const partenze = a.rotte ? leggiRotte(a.rotte) : [['home', '/']];
    let rotte = partenze, rotti = [];
    if (a.giro) { const ctx = await contesto(b, a, SCENE['390'], a.base); ({ rotte, rotti } = await giro(ctx, a, partenze)); await ctx.close(); }
    rotte = nomiUnici(rotte);
    if (!rotte.length) throw new Error('nessuna pagina raggiunta: indirizzo giusto? serve --entra o --stato?');
    const ris = { data: ora.toISOString(), base: a.base, rotte, linkRotti: rotti, scene: {}, errori: [] };
    for (const sc of scene) {
      const ctx = await contesto(b, a, sc, sc.base), p = await ctx.newPage(), dir = path.join(out, sc.n);
      fs.mkdirSync(dir, { recursive: true });
      let errs = [];
      p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 150)));
      p.on('pageerror', e => errs.push('JS ' + e.message.slice(0, 150)));
      p.on('requestfailed', r => errs.push('RETE ' + r.url().replace(sc.base, '')));
      p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.url().replace(sc.base, '')));
      const pagine = ris.scene[sc.n] = {};
      for (const [nome, url] of rotte) {
        errs = [];
        let st; try { const r = await p.goto(sc.base + url, { waitUntil: 'networkidle', timeout: 20000 }); st = r && r.status(); } catch (e) { st = 'errore ' + e.message.slice(0, 60); }
        await p.evaluate(() => document.fonts.ready).catch(() => {});
        // animazioni d'ingresso alla fine, così lo scatto non le prende a metà (le infinite restano)
        await p.evaluate(() => document.getAnimations().forEach(x => { if (isFinite(x.effect?.getComputedTiming().endTime)) x.finish(); })).catch(() => {});
        await p.waitForTimeout(100);
        const c = await p.evaluate(controlli, { tocco: !!sc.tocco, minimo: tok ? tok.tocco : 44, W: sc.w }).catch(e => ({ err: e.message }));
        Object.assign(c, { url, st, errori: [...errs] });
        await p.screenshot({ path: path.join(dir, nome + '.png'), fullPage: true }).catch(() => {});
        if (sc.n === '1440') {
          fs.mkdirSync(path.join(out, 'aria'), { recursive: true });
          fs.writeFileSync(path.join(out, 'aria', nome + '.yml'), await p.locator('body').ariaSnapshot().catch(e => '# ' + e.message));
          c.tab = await giroTab(p);
        }
        pagine[nome] = c;
      }
      ris.errori.push({ scena: sc.n, ...(await paginaErrore(p, sc.base + '/scatta-pagina-che-non-esiste')), caso: 'indirizzo che non esiste' });
      await p.screenshot({ path: path.join(dir, '_errore-404.png'), fullPage: true }).catch(() => {});
      await ctx.close();
      console.log('scena', sc.n, 'fatta:', rotte.length, 'pagine');
    }
    if (a.entra || a.stato) { // sessione scaduta: una pagina interna senza accesso
      const interna = rotte.find(r => r[1] !== '/') || rotte[0];
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await ctx.newPage();
      ris.errori.push({ scena: '390', ...(await paginaErrore(p, a.base + interna[1])), caso: 'sessione scaduta' });
      await p.screenshot({ path: path.join(out, '_errore-sessione.png'), fullPage: true }).catch(() => {});
      await ctx.close();
    }
    fs.writeFileSync(path.join(out, 'controlli.json'), JSON.stringify(ris, null, 1));
    fs.writeFileSync(path.join(out, 'riepilogo.md'), riepilogo(ris, tok));
    console.log('scatti e riepilogo in', out);
  } finally { await b.close(); }
}

async function giroTab(p) {
  const passi = [];
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press('Tab');
    const f = await p.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      const s = getComputedStyle(e), anello = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
      return { cosa: e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''), nome: (e.getAttribute('aria-label') || e.innerText || e.value || '').trim().slice(0, 30), anello };
    });
    if (!f || (passi.length && passi[0].cosa === f.cosa && passi[0].nome === f.nome)) break; // tornato in cima
    passi.push(f);
  }
  return passi;
}

function riepilogo(ris, tok) {
  const r = [`# Giro delle schermate, ${ris.data.slice(0, 16).replace('T', ' ')}`, '', `App: ${ris.base} · ${ris.rotte.length} pagine · scene: ${Object.keys(ris.scene).join(', ')}`, ''];
  const voci = [['scorreDiLato', 'scorre di lato'], ['senzaNome', 'comandi senza nome'], ['piccoli', 'bersagli sotto il minimo (un filtro da 36 con l\'area allargata è ammesso: guardalo)'], ['campiSotto16', 'campi sotto 16 px (il telefono ingrandisce)'],
    ['tagliati', 'testi tagliati'], ['immaginiRotte', 'immagini rotte'], ['fontNonCaricati', 'font dichiarati e non caricati'], ['errori', 'errori di console e di rete']];
  r.push('## Difetti per scena', '');
  for (const [sn, pagine] of Object.entries(ris.scene)) {
    const righe = [];
    for (const [nome, c] of Object.entries(pagine)) {
      if (c.err) { righe.push(`- ${nome}: controlli non eseguiti (${c.err})`); continue; }
      if (c.st !== 200) righe.push(`- ${nome}: stato ${c.st}`);
      for (const [k, t] of voci) { const v = c[k]; if (v && (Array.isArray(v) ? v.length : true)) righe.push(`- ${nome}, ${t}: ${Array.isArray(v) ? v.slice(0, 4).join('; ') + (v.length > 4 ? ` (+${v.length - 4})` : '') : v}`); }
      if (sn.endsWith('ridotto') && c.animazioni) righe.push(`- ${nome}: ${c.animazioni} animazioni ancora in corso con movimento ridotto`);
      if (c.tab) { const senza = c.tab.filter(x => !x.anello); if (senza.length) righe.push(`- ${nome}, fuoco di tastiera senza anello visibile: ${senza.slice(0, 4).map(x => `${x.cosa} «${x.nome}»`).join('; ')}`); }
    }
    if (sn === '390-scuro' && ris.scene['390']) {
      const uguali = Object.keys(pagine).filter(n => ris.scene['390'][n] && ris.scene['390'][n].sfondo === pagine[n].sfondo);
      if (uguali.length) righe.unshift(`- lo scuro non cambia lo sfondo in ${uguali.length === Object.keys(pagine).length ? 'nessuna pagina' : uguali.join(', ')} (se lo scuro non è previsto, dichiararlo in una riga)`);
    }
    r.push(`### ${sn}`, '', ...(righe.length ? righe : ['- niente da segnalare']), '');
  }
  if (ris.linkRotti.length) r.push('## Link rotti trovati nel giro', '', ...ris.linkRotti.map(l => `- ${l.url}: stato ${l.st}${l.da ? `, linkato da ${l.da}` : ''}`), '');
  r.push('## Stati d\'errore', '');
  for (const e of ris.errori) r.push(`- ${e.scena}, ${e.caso} (${e.url.replace(ris.base, '')}): stato ${e.st}, ${e.ritorno ? 'con un ritorno' : '**senza ritorno: testo grezzo del server?**'}`);
  r.push('', '## Stessa classe, stessa misura', '', 'Altezza, angolo e corpo misurati fra tutte le pagine di una scena; più di una riga per classe è un difetto, salvo una differenza scritta nel DESIGN.md.' + (tok ? ' «fuori» = diverso dai token.' : ' Senza `--token` non si confronta con la tabella.'), '');
  for (const sn of ['390', '1440']) {
    const pagine = ris.scene[sn]; if (!pagine) continue;
    for (const cl of ['pulsante', 'campo']) {
      const g = {};
      for (const [nome, c] of Object.entries(pagine)) for (const m of (c.classi || {})[cl] || []) { const k = `h ${m.h} · angolo ${m.angolo} · corpo ${m.corpo}`; (g[k] = g[k] || { n: 0, pagine: new Set(), m }).n++; g[k].pagine.add(nome); }
      const v = Object.entries(g).sort((x, y) => y[1].n - x[1].n); if (!v.length) continue;
      r.push(`**${cl}, ${sn}** (${v.length} ${v.length === 1 ? 'misura' : 'misure'})`, '');
      for (const [k, x] of v) r.push(`- ${k}: ${x.n} ${x.n === 1 ? 'volta' : 'volte'} in ${[...x.pagine].slice(0, 3).join(', ')}${x.pagine.size > 3 ? '…' : ''}${tok ? fuori(x.m, tok[cl], sn === '390') : ''}`);
      r.push('');
    }
  }
  r.push('## Che cosa questo giro non prova', '', '- oggetto cancellato aperto da un link vecchio, errore del server, modulo inviato con errori: aggiungi le loro rotte in `--rotte`, o provali a mano',
    '- caso peggiore dei dati (break-ui): una seconda copia dell\'app con quei dati, passata con `--dati nome=indirizzo`',
    '- testo grande col comando dell\'app, se c\'è (`1440-grande` è lo zoom del browser al 200%); il telefono vero e Safari', '- il giudizio: gli scatti vanno guardati, i numeri dicono solo dove guardare', '');
  return r.join('\n');
}

function fuori(m, t, dito) {
  if (!t) return '';
  const h = dito && t.dito ? t.dito : t.altezza, d = [];
  if (h && Math.abs(m.h - h) > 1) d.push(`altezza ${h}`);
  if (t.angolo != null && !(t.angolo >= 999 ? m.angolo >= m.h / 2 - 1 : Math.abs(m.angolo - t.angolo) <= 0.5)) d.push(`angolo ${t.angolo}`);
  if (t.corpo && Math.abs(m.corpo - t.corpo) > 0.5) d.push(`corpo ${t.corpo}`);
  return d.length ? ` · **fuori** (token: ${d.join(', ')})` : '';
}

if (require.main === module) main().catch(e => { console.error('scatta.js:', e.message); process.exit(1); });
module.exports = { argomenti, leggiRotte, misureToken, fuori, nomeDi, nomiUnici, SALTA };
