---
name: PindotUI
description: Componenti web con l'aspetto della «Tela»
colors:
  tela: "#f7f5f0"
  puntini: "#ddd9ce"
  superficie: "#ffffff"
  velo: "#efede7"
  tasto: "#ece9e1"
  linea: "#dedad0"
  inchiostro: "#1c1b19"
  giallo: "#ffd60a"
  giallo-sopra: "#ffdf3d"
  avviso: "#9a5b00"
  errore: "#b3261e"
  buio: "#161617"
  data: "#ff3b30"
  grigio: "#45443f"
typography:
  testo:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: "28px"
  secondario:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  cifra:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 500
    lineHeight: "40px"
    fontFeature: "tnum"
  didascalia:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "20px"
  titolo-3:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "28px"
  titolo-2:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: "28px"
  titolo-1:
    fontFamily: "Jost, -apple-system, Roboto, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: "36px"
rounded:
  campo: "12px"
  scheda: "20px"
  pillola: "999px"
  etichetta: "999px"
  pulsante: "999px"
  riga: "12px"
  pannello: "26px"
  miniatura: "10px"
  segno: "4px"
  tile: "18px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
components:
  comando-principale:
    backgroundColor: "{colors.giallo}"
    textColor: "{colors.inchiostro}"
    rounded: "{rounded.pillola}"
    height: "36px"
    padding: "0 16px"
  comando-principale-sopra:
    backgroundColor: "{colors.giallo-sopra}"
  comando:
    backgroundColor: "{colors.tasto}"
    textColor: "{colors.inchiostro}"
    rounded: "{rounded.pillola}"
    height: "36px"
    padding: "0 16px"
  comando-in-riga:
    backgroundColor: "{colors.inchiostro}"
    textColor: "{colors.superficie}"
    rounded: "{rounded.pillola}"
    height: "36px"
  scheda:
    backgroundColor: "{colors.superficie}"
    rounded: "{rounded.scheda}"
    padding: "16px 20px"
  campo:
    backgroundColor: "{colors.velo}"
    textColor: "{colors.inchiostro}"
    rounded: "{rounded.campo}"
    height: "44px"
    padding: "0 12px"
  foglio:
    backgroundColor: "{colors.superficie}"
    rounded: "{rounded.pannello}"
    padding: "24px"
---

# Design System: PindotUI (la «Tela»)

Regole generali della Tela.

## Overview
**Creative North Star: «Il tavolo luminoso di un'app di sistema»**

Una superficie chiara a puntini su cui gli oggetti stanno appoggiati: schede, foto, finestre. I comandi galleggiano sopra, in pillole bianche con un velo sfocato. Riferimento visto: Freeform di Apple. Il resto è neutro: un carattere, un inchiostro quasi nero, grigi caldi, un solo giallo per il comando principale. Le tinte pastello, in vetro, stanno su etichette, filtri, tondi e messaggi; il colore vivo nelle foto.

Fondo chiaro per lavorare; fondo scuro (`buio`, puntini `#2c2c2e`) solo quando una foto si apre in grande.

**Key Characteristics:**
- Superficie `tela` con puntini da 1 px ogni 24 px.
- Oggetti bianchi con ombra morbida, mai bordi spessi.
- Comandi a pillola che galleggiano: in alto a sinistra il nome o Indietro, al centro i comandi della schermata; sotto i 760 px scendono in una pillola in basso.
- Un solo giallo, solo per il comando principale.
- Jost in tre pesi: 400 per il testo, 500 per pulsanti, nomi in risalto e cifre, 600 solo per i titoli. `compatta` ha pesi suoi (vedi Typography e Layout).

## Misure
Una fonte sola: `tokens.json` (formato DTCG). Da lì `strumenti/genera.py` scrive `pindot/tema.css` e i valori del front matter qui sopra. Numeri di partenza: unità 4, corpo 18, tratto delle icone 1,5.

- **Distanze**: `var(--spazio-1|2|3|4|5|6|8|12)`. **Corpi**: `var(--corpo-<ruolo>)`. **Angoli**: `var(--<classe>-angolo)`. **Altezze**: `var(--<classe>-altezza)`. **Larghezze**: `var(--larghezza-pannello|scheda|modulo|pagina|ampia)`. **Durate**: `var(--durata-rapida|normale|ampia|foglio)`. **Livelli**: `var(--livello-fisso|barra|menu|foglio|avviso|visore)`. **Ombre**: `var(--ombra-bassa|alta|foglio|scelta|interruttore)`. **Icone**: 16, 20, 24, 40 px, col tratto che resta 1,5 px visibile a 24 e si ispessisce alle taglie piccole.
- **Classi**: etichetta 28 · avatar 28 (il tondo dei giorni nel calendario; quello delle iniziali è `interlinea-didascalia` + `spazio-3`: 32, col testo grande 36) · pulsante 36 · campo 44 · riga 56 · scheda (spazio 20, angolo 20) · pannello (angolo 26) · miniatura (larghezza 160, angolo 10) · segno (angolo 4) · tile (angolo 18) · barra 4 · pallino 8 · casella 20 · interruttore 52×32 (il tondo è 4 meno dell'altezza) · anteprima 72 · area 96. Con `compatta` alcune hanno un valore loro (gruppo `compatta`, vedi Layout). Una classe nuova è una riga nuova di `tokens.json` con il suo perché, scritta prima di usarla.
- **Punti di rottura**: 520, 760, 1000, 1360. In una `@media` non entrano variabili: si scrive `max-width:759.98px` e `min-width:760px`: non si sovrappongono e a 760 esatti non resta un buco: lì i comandi della barra stanno in alto. La finestra sale dal basso sotto i 520 px.
- Il mezzo gradino 2 px e il filetto 1 px si scrivono a mano.

## Colors
### Primary
- **Giallo** (#ffd60a): solo il comando principale della schermata, con testo `inchiostro` (12:1). Al passaggio `giallo-sopra`.

### Neutral
- **Tela** (#f7f5f0) con **Puntini** (#ddd9ce): il fondo.
- **Superficie** (#ffffff): schede, finestre.
- **Velo** (#efede7): campi, scelte a pillola, opzioni.
- **Tasto** (#ece9e1): comando secondario; segnaposto di una foto mancante.
- **Linea** (#dedad0): separatore fra le righe di una scheda.
- **Inchiostro** (#1c1b19): testo, contorno della cosa scelta, comando in riga.
- **Grigio** (#45443f): testo secondario (9:1 sulla tela).
- **Avviso** (#9a5b00): una riga che chiede di sistemare qualcosa senza bloccare. **Errore** (#b3261e): campo sbagliato, comando che toglie.
- **Data** (#ff3b30): il segno dei giorni con una data.

### Tinte
Sette tinte pastello: rosa, arancio, giallo, verde, acqua, azzurro, viola (gruppo `tinta` di `tokens.json`). Ognuna ha quattro forme:
- **Vetro**: trasparente, lascia vedere i puntini. È la forma normale per etichette, filtri, tondi delle icone e messaggi. Ciò che galleggia (l'avviso breve) tiene sotto il suo velo bianco, con la tinta stesa sopra: se no si leggerebbe la pagina attraverso.
- **Pastello**: opaco; sostituisce il vetro con «trasparenza ridotta» e dove sotto c'è una foto.
- **Pieno**: segni piccoli (un pallino, una barra di un grafico) su bianco o tela, mai dietro una scritta; sopra il vetro della stessa tinta si vede poco (sotto 3:1 per giallo, verde, acqua e azzurro).
- **Scritta**: testo e icone sopra vetro, pastello o bianco.

Un pezzo prende la tinta con una classe (`tinta-azzurro`…). Barra e schede restano bianche. Il colore non è mai l'unico segno: c'è sempre una scritta o un'icona. La tinta gialla non è il **Giallo** del comando principale; `avviso` ed `errore` restano quelli.

Le tinte stanno su due livelli. Le tinte di stato hanno lo stesso significato in ogni app; quelle di categoria lo prendono dall'app.
- **Stato**: verde = fatto, arancio = attenzione, rosa = mancante.
- **Categorie**: azzurro, viola, acqua e giallo.

Mai sui pannelli né sulle schede. Quando quasi tutto è fatto si segna solo l'eccezione. I **pieni** hanno tutti la stessa luminosità: due segni accanto si distinguono anche per la forma (pieno, righe, vuoto), oppure usando la forma **Scritta**.

I colori delle sezioni e dei programmi sono dell'app, non della libreria: sceglie una delle quattro tinte libere, o passa il suo con `--c`.

**The One Yellow Rule.** In una schermata c'è al massimo un comando giallo. Gli altri sono `tasto` o trasparenti.

## Typography
**Jost** (licenza OFL, file nel repository), poi il carattere del dispositivo. Spaziatura delle lettere 0. Le sue minuscole sono basse (0,47 del corpo; Roboto 0,53): un testo va circa due pixel sopra la misura che avrebbe in un carattere di sistema. Sette ruoli:
- **Titolo 1** (600, 30px, interlinea 36): titoli grandi.
- **Titolo 2** (600, 24px, interlinea 28): titolo di una finestra, nome di una scheda col sottotitolo.
- **Titolo 3** (600, 20px, interlinea 28): nome nella barra, titolo di un gruppo.
- **Testo** (400, 18px, interlinea 28): corpo di base.
- **Secondario** (400, 16px, interlinea 24): righe di stato, sottotitoli, etichette dei campi.
- **Didascalia** (400, 15px, interlinea 20): conteggi. È la misura più piccola.
- **Cifra** (500, 36px, cifre tabellari): un totale.

Le cifre hanno tutte la stessa larghezza (tabellari) solo dove si incolonnano o cambiano sul posto: cifra, importo di una riga, conto di una tendina, quantità di un avanzamento, celle `n` di una tabella. Nel testo e nei nomi sono proporzionali.

Regole di lettura:
- Titolo e sottotitolo si staccano per tre cose insieme: misura (almeno una volta e mezza), peso e colore; fra loro 4 px.
- Secondario e Didascalia non stanno mai direttamente sui puntini: vanno su `superficie` (una scheda) o su un altro fondo liscio. Sui puntini stanno solo titoli e testo. Eccezione voluta: la scritta dentro una tinta in vetro (etichette, filtri), scura e almeno 6,5:1.
- Righe lunghe al massimo 66 caratteri.

Con «testo grande» (gruppo `grande` di `tokens.json`) corpi e interlinee crescono di un sesto, le misure no. Le app che si usano al computer mettono la classe `compatta` su `<html>` (gruppo `compatta`): corpi da 14 a 20 invece che da 15 a 24, titolo 1 e cifra uguali, i campi a 16, così al dito iOS non ingrandisce, e pesi più leggeri: testo, secondario e didascalia 350, risalto 490, titoli 500, cifra invariata. I comandi hanno pesi e misure loro (vedi Layout). Con tutte e due vince «testo grande», pesi e misure compresi. Il titolo della schermata sta nella barra e non si ripete nella pagina. Con la compatta il titolo 2 è 1,33 volte il secondario, meno della regola: lo stacco lo dà il peso, 500 contro 350.

## Layout
- Larghezza massima del contenuto 1040px. Margini: 32px sopra, 24px ai lati; 20px e 16px sotto i 520 px. Spazio in fondo per la pillola dei comandi.
- Comandi alti 36px, 44px dove si usa il dito (`pointer:coarse`), a ogni larghezza.
- Con `compatta`, col mouse: pulsante 32, `piccolo` 28 (dentro una riga), `ampio` 36 (il principale della schermata, uno solo, non nella barra); voce di scelta e linguette 28, di chips 35; interruttore 36×21; ⋯ 28. Chi è alto quanto un pulsante (filtro, tondo di riga, giorno del calendario) lo segue. Col dito queste misure restano quelle da dito. Sempre: ai lati del pulsante 14 (piccolo 10, ampio 18) e delle chips 10; corpo 15 (scelte con interlinea 20); l'icona di un pulsante 4 px più vicina al bordo, prima o dopo la parola; ⋯ su `tasto` col segno `inchiostro`; tondo dei passi 26. Pesi: pulsante 410, `pri` 550, `piccolo` 440, voci 370, voce scelta o linguetta aperta 500 (le chips restano 370). Fuori da `compatta`, `piccolo` e `ampio` sono come gli altri pulsanti.
- Con `compatta`, col mouse: campi 32 (l'area di testo resta alta), voci di menu 32, riga di tabella 35 più il filo, casella o pallino da 16 in una riga di 28, pomello dello slider 16, titolo di una sezione piana 32. Senza `compatta`: 44, 44, 52 più il filo, 20 in una riga di 36. Col dito restano quelle da dito: campi e righe di casella 44, il lato 20, la tabella coi suoi 12 sopra e sotto, le voci nel foglio dal basso 56. Le pillole della barra e l'avviso breve restano alti 44; i pulsanti dentro sono da 32.
- Con `compatta`, anche col dito: ciò che è spento si attenua al 55% invece che al 40%; la voce scelta di un menu e l'opzione scelta hanno un fondo `tasto` al posto del contorno (la voce col fuoco o col mouse sopra è `tasto` più scuro), l'opzione non scelta non ha fondo e al passaggio prende il `velo`.
- Finestra: 560px; `largo` 680; `ampio` 860, per contenuti a due colonne. Le ultime due da 760 px in su.
- Barra fissa (app da computer), da 760 px: alta 52, 48 in `compatta`, 60 col dito (il pulsante e 8 sopra e sotto), larga quanto la finestra, ai lati 24 più le zone sicure; nome a sinistra, comandi a destra, stato all'estremità.
- Navigazione a pila: ‹ torna alla schermata madre. Mese e filtri cambiano la schermata sul posto e non aggiungono voci alla cronologia; le linguette sì: Indietro torna a quella di prima, tranne dentro una finestra, dove non cambiano né indirizzo né cronologia.
- Le righe di pulsanti, filtri e pillole vanno a capo, non scorrono di lato.

## Elevation & Depth
Tre livelli, sempre ombre morbide con spostamento verso il basso.
- **Appoggiato** (`--ombra-bassa`): schede, foto.
- **Galleggiante** (`--ombra-alta`): pillole dei comandi e avviso breve, con velo bianco all'82-92% e sfocatura 20px; menu e riquadro a comparsa, su `superficie` piena: si leggono, non lasciano passare la pagina.
- **Finestra** (`--ombra-foglio`): sopra un velo nero al 18%.
Con «trasparenza ridotta» le pillole diventano bianche piene.

**Vetro**, facoltativo, solo dove sotto passano foto: barra, pannello, riepilogo e pillola di comandi al 76% di bianco (gruppo `vetro`), sfocatura 24px e saturazione 1,5, orlo chiaro all'interno e `--ombra-vetro`. Dentro, contorni e corsie dei controlli sono inchiostro al 58%, le tinte opache, gli errori su `superficie`, il verde e l'arancio dello slider a fasce al 70% (col resto inchiostro). Mai vetro sopra vetro.

## Shapes
Segno 4px, miniatura 10px, campo e riga 12px, tile 18px, scheda 20px, finestra 26px, comandi e scelte a pillola. Un oggetto dentro un altro ha l'angolo più piccolo del contenitore.

## Components
- **Barra galleggiante**: pillola alta 44px con Indietro e nome; i comandi in una seconda pillola al centro. Ciò che scorre svanisce nel colore della tela prima delle pillole: nessun comando si vede o si tocca dietro un altro. Il margine alto della barra non fa scorrere la pagina. Da 760 px il nome ha un posto suo (240, o metà barra; 160 se c'è lo stato a destra): il resto va ai comandi.
- **Comandi**: principale giallo, secondario `tasto`, in una riga di scheda nero pieno, quello che toglie qualcosa grigio col testo in `errore` e rosso pieno solo alla pressione. Pressione al 97%. Disattivato al 40% (55% in `compatta`). Chi è solo un'icona ha sempre il nome (`aria-label` e `title`). Dentro una riga o una cella il comando è `nudo`: senza fondo a riposo, col fondo di sempre al passaggio e alla pressione. In un gruppo a scelta unica (`role="radio"`) la voce scelta ha l'aspetto di un comando acceso. In un pannello i comandi senza fondo stanno uno per riga, icona e parola a sinistra sul filo dei testi: **un solo pulsante pieno per pannello**, i dettagli in una sezione chiusa.
- **Barra fissa**: piena, su `superficie`, col filo `linea` sotto; niente pillole, ombre, velo né sfocatura. Un campo di ricerca dentro è su `velo`, senza ombra.
- **Casella e pallino**: il controllo del sistema color inchiostro e la sua parola, senza scheda né bordo; si tocca tutta la riga. Per una scelta che non ha bisogno di spiegazione. L'anello del fuoco, qui e nell'opzione, sta attorno a tutta l'etichetta.
- **Tendina in riga**: larga quanto la parola, senza fondo, la parola allineata alla colonna.
- **Scheda a righe**: righe da 56px, testo a sinistra, cifre o miniature a destra, separatore `linea`.
- **Schede affiancate**: colonne da almeno 272px, una sola sul telefono.
- **Finestra**: al centro sopra i 520 px, dal basso sotto. Titolo, campi, ✕ Annulla e ✓ Salva come icone col nome; a parole i comandi con un significato proprio. Dal basso, col dito, si chiude trascinandola in giù, e lo dice una maniglia in cima (`spazio-8` × `spazio-1`, del colore del contorno dei controlli), anche sul menu a foglio. La maniglia c'è solo dove il gesto c'è: non sulle conferme, su una finestra, un titolo o un menu che scorre, a pagina ingrandita, senza script.
- **Scelta a pillola**: due o tre voci su `velo`, la scelta in bianco con ombra leggera.
- **Voci da accendere (chips), tendina scelta**: bianco con contorno inchiostro da 2px, mai pieno nero.
- **Opzione**: riga su `velo` con il pallino nativo color inchiostro, titolo e una riga di spiegazione; la scelta è bianca col contorno inchiostro (in `compatta` fondo `tasto`, le altre senza fondo); spenta, solo il titolo al 55% e il motivo scritto resta pieno.
- **Menu**: tasto destro o ⋯ al computer (riquadro nel punto del mouse), pressione lunga o ⋯ al tocco (foglio dal basso). Ogni azione sta in un posto solo, nella barra o nel menu. Aperto dalla barra, il riquadro sta fuori dalla pillola (o dalla barra fissa) e non ne copre il bordo.
- **Messaggio fisso**: i comandi accanto al testo stanno al centro in verticale.
- **Tabella di cifre**: senza intestazione, nessun filo sopra la prima riga.
- **Pannello**: colonna di lavoro di lato, alta quanto il contenuto o, a richiesta, quanto lo schermo. Può galleggiare sopra il contenuto, a destra o a sinistra; al telefono in basso, al più quattro decimi dello schermo.
- **Miniature senza riquadro**: nelle proporzioni della foto, col lato lungo uguale per tutte, centrate, con un filo attorno (non un'ombra: con tante foto lo scorrimento rallenta) e nessun fondo. I segni stanno sulla foto. Un secondo comando (la lente) sta in alto a destra, in un tondo bianco pieno.
- **Riquadro a comparsa**: si apre da un pulsante, accanto, galleggiante come il menu ma con campi e testo; non ferma la pagina.
- **Linguette**: voci larghe quanto la parola su `velo`, l'aperta in bianco; vanno a capo.
- **Sezione che si apre**: una riga con la freccia, da sola o dentro una scheda; dentro un pannello è piana, un filo senza superficie.
- **Avanzamento**: barra da 8 px, inchiostro o una tinta su `tasto`, con la quantità scritta sopra.
- **Avviso breve**: pillola bianca, con una tinta sopra il velo se serve, in basso al centro, con ↶ quando l'azione si può disfare. Uno alla volta.
- **Errore di un campo**: riga in `errore` sotto il campo; errore di tutto il modulo in un riquadro sopra i campi.
- **Miniature**: griglia che riempie, foto intera nel riquadro. La scelta è un anello inchiostro staccato dalla foto con la spunta in un tondo, mai solo un colore; il fuoco sta più in fuori. Sopra la foto, etichetta su fondo pieno in basso a sinistra e conto in alto a destra.
- **Ricerca con le parole**: un campo su `velo` con le parole in pillole bianche davanti a ciò che si scrive.
- **Riepilogo che resta in alto**: scheda galleggiante sotto la barra, testo a sinistra e comandi a destra, al più quattro decimi dello schermo.
- **Taglio**: linea verticale inchiostro nello spazio fra due foto; spenta, si vede al passaggio e al fuoco (al dito sempre, chiara). Le foto non si spostano.
- **Somme e voti**: segmenti (una striscia da `pallino`, con la legenda), barre (nome, cifra, sotto la barra) e valori affiancati con il confronto scritto. Con tre parti si usano forme diverse (pieno, righe o scuro, vuoto), non solo tinte. Accanto a una percentuale la barra è lunga quella; senza, si misura sulla voce più alta. Il numero è sempre scritto: la figura non lo sostituisce.
- **Stato in una riga**: l'etichetta accanto all'importo; sul telefono sotto il nome.
- **Slider**: per regolazioni. Corsia da `barra` nel grigio dell'interruttore spento (3:1 sul bianco e sul velo), parte percorsa inchiostro, pomello bianco da `casella` col contorno dello stesso grigio; accanto, il campo col numero esatto e l'unità.
- **Slider a fasce**: dove lo stato del valore conta. Corsia da `pallino` in tre tratti, verde e arancio pieni e `errore` (non il rosa, che dice «mancante»), o l'inverso, con uno stacco da 2 px; niente parte percorsa. Lo stato è sempre scritto accanto.
- **Pillola di comandi**: comandi di vetro appoggiati su una foto, in riga, larga quanto il contenuto e a capo; angolo, spazi e pulsanti come il gruppo dei comandi nella barra.

## Do's and Don'ts
### Do:
- **Do** tenere un solo comando giallo per schermata.
- **Do** usare per i comandi le icone delle app comuni, col nome.
- **Do** provare ogni pezzo a 360, 390, 900 e 1440 px, con dati e da vuoto, con un titolo lunghissimo, col tocco vero.
- **Do** dare a ogni azione che toglie qualcosa un ↶ nell'avviso breve.
- **Do** scrivere testi asciutti e standard: sostantivo e stato («copia già presente»).

### Don't:
- **Don't** richiamare il mondo dell'app (pellicola, provino, carta, camera oscura), né nell'aspetto né nei nomi.
- **Don't** inclinare oggetti o dare colore alle schede.
- **Don't** mettere etichette in maiuscoletto sopra i titoli o numeri di sezione.
- **Don't** usare bordi spessi, una barra colorata su un lato di una scheda, il corsivo.
- **Don't** mettere il contorno dei controlli (#8c8a82) sul velo o sul tasto (2,95:1 e 2,85:1, ne servono 3), né `avviso` (#9a5b00) come testo sul tasto (4,47:1, ne servono 4,5).

## Movimento
Curva `cubic-bezier(.23,1,.32,1)`; foglio dal basso `cubic-bezier(.32,.72,0,1)` in 400ms. Schermata nuova: dissolvenza con scala da 0,985 in 300ms. Pressione 160ms. Le righe di una scheda salgono una alla volta solo entrando nella schermata (30ms fra l'una e l'altra). Queste due entrate, della schermata e delle righe, le fa l'app: la libreria non le fa. La sezione che si apre cresce e si richiude in altezza in `durata-normale`, dove il browser lo sa fare; lo slider segue il dito senza movimento suo. Sul telefono il foglio dal basso segue il dito che lo trascina in giù: rilasciato con uno strappo o oltre un terzo dell'altezza esce, se no torna su. Niente movimento su ciò che si ripete spesso. Con «movimento ridotto» restano solo le dissolvenze.

Restare nella stessa schermata (filtro, Annulla, cambio mese) non è una schermata nuova: niente entrata, fuoco e scorrimento dove erano.

## Telefono
Le app si usano soprattutto dal telefono, col dito.
- Niente blu di sistema al tocco: la pressione la mostra `:active`.
- Una pressione lunga su un comando non seleziona il testo; i testi veri restano selezionabili.
- `touch-action:manipulation` su collegamenti e pulsanti.
- Campi di testo da almeno 16 px, se no iPhone ingrandisce la pagina.
- Dopo un tocco nessun anello del fuoco: il fuoco si riporta solo a chi usa la tastiera.
- Nessuna pagina scorre di lato a 360 e 390 px; una parola non si spezza a metà.
- Bersagli da 44 px; `:hover` solo dentro `@media (hover:hover) and (pointer:fine)`.
- Zona sicura in basso (`env(safe-area-inset-bottom)`) per finestre, avviso e pillola dei comandi.
