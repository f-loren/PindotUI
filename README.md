# PindotUI

Componenti web con l'aspetto della «Tela»: fondo chiaro a puntini, oggetti bianchi, comandi a pillola che galleggiano, un solo comando giallo per schermata. HTML, CSS e JavaScript semplici, senza passi di costruzione né dipendenze: vanno bene in una pagina servita da un server qualunque e in un'app Tauri. I testi per i lettori di schermo sono in italiano e si possono cambiare.

*Plain HTML, CSS and JavaScript web components, no build step. Documentation is in Italian.*

## Usarla in un'app
1. Copia la libreria nella cartella dei file web dell'app:
   ```
   strumenti/copia.sh /percorso/della/cartella/web
   ```
2. Nella pagina, in quest'ordine: `pindot/tema.css`, `pindot/pindot.css`, il foglio dell'app; poi `pindot/pindot.js` con `defer`.
3. La copia non si modifica: il comando scrive le impronte dei file e la volta dopo si ferma se qualcuno li ha toccati. Le novità stanno in `pindot/VERSIONE`.

Uso di ogni pezzo: `docs/PEZZI.md`. Aspetto, misure e colori: `DESIGN.md` e `tokens.json`. Un difetto o un pezzo che manca si segnala con una issue.

## Vedere i pezzi
```
python3 -m http.server 8000
```
Poi `http://localhost:8000/campionario/`. Aperto come file, le icone non si vedono.

## Prove
```
node --test
```
Servono Node, Python 3 e Playwright con Chromium.

## Licenza
PindotUI è sotto [GNU AGPL versione 3](LICENSE) (AGPL-3.0-only): chi la usa in un'app, anche solo offerta in rete, deve rendere disponibile il codice alle condizioni della licenza. Le parti di altri tengono la loro licenza:

| Che cosa | Licenza | Testo |
|---|---|---|
| Carattere Jost | SIL OFL 1.1 | `pindot/Jost-OFL.txt` |
| Icone Lucide | ISC, alcune MIT | `pindot/icone-LICENZA.txt` |
| Parti di `pindot.js` da Basecoat | MIT | `pindot/BASECOAT-LICENZA.txt` |
| `copia.sh` in `strumenti/` | AGPL, come la libreria | `LICENSE` |
| `genera.py`, `misura.py` e `scatta.js` in `strumenti/` | MIT | `strumenti/LICENSE` |
