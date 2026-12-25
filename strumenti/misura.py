#!/usr/bin/env python3
"""Misuratore: trova le misure scritte a mano nel codice di un'app (Swift, CSS, Python con Qt)
e scrive un rapporto HTML: quante sono, quanti valori diversi, dove stanno,
e in quale gradino della scala del pannello cadrebbero.

Uso:  python3 misura.py <cartella del progetto> [--unita 4] [--token tokens.json] [--out rapporto.html] [--json]
                        [--includi docs,mockup] [--icona REGEX] [--severo] [--prima conto.json] [--rem 16]
Con --token (il tokens.json del pannello) dice quali valori stanno fuori dal sistema di misure.
Come controllo che blocca: --severo esce con 1 se c'è un valore fuori dai token o un nome che ripete il numero;
--prima esce con 1 se una voce ha più misure a mano del conto salvato prima (python3 misura.py . --json > conto.json).
Con --json e senza --out non scrive il rapporto HTML: il JSON porta versione e opzioni, e --prima avvisa se il conto viene da altre.
Nessuna dipendenza. Legge soltanto: non modifica nessun file del progetto.
"""
import argparse, colorsys, html, json, os, re, sys
from collections import Counter, defaultdict
from datetime import date

SALTA = {"docs", "mockup", "mockups", ".git", ".build", "build", "DerivedData", "node_modules", "dist", "vendor", "_archivio",
         "Pods", ".swiftpm", "Tests", "test", "tests", "_build", "prototipo_python", "venv", "env", "site-packages", "__pycache__"}
NUM = r"(\d+(?:\.\d+)?)"
VERSIONE = "2026-12-20b"  # cambia quando cambia come si conta: un conto salvato da un'altra versione non è confrontabile
REM = 16  # px di 1rem, cioè la font-size di :root (--rem)

CATEGORIE = {
    "spazi": "Spazi (padding, spacing, margini, gap)",
    "angoli": "Angoli arrotondati",
    "altezze": "Altezze fisse",
    "larghezze": "Larghezze fisse",
    "testo": "Corpi del testo fissi",
    "durate": "Durate delle animazioni",
    "colori": "Colori scritti a mano",
    "ombre": "Ombre scritte a mano",
    "livelli": "Livelli (z-index)",
    "font": "Famiglie di caratteri",
    "breakpoint": "Punti di rottura (@media)",
    "icone": "Grandezze delle icone",
    "tratti": "Spessori del tratto delle icone",
    "colonne": "Colonne scritte a mano (grid-template-columns)",
    "nomi-numero": "Nomi che ripetono il numero (--f15: 15px)",
}
STRINGHE = {"colori", "ombre", "font", "breakpoint", "colonne", "nomi-numero"}  # valori che si contano come testo, non come numero

# ── Swift ──
SW = [
    ("spazi", re.compile(r"\.padding\(\s*(?:[^,()]*,\s*)?" + NUM + r"\s*\)")),
    ("spazi", re.compile(r"\bspacing:\s*" + NUM)),
    ("angoli", re.compile(r"cornerRadius:\s*" + NUM)),
    ("angoli", re.compile(r"\.cornerRadius\(\s*" + NUM)),
    ("larghezze", re.compile(r"\b(?:min|max|ideal)?[Ww]idth:\s*" + NUM)),
    ("altezze", re.compile(r"\b(?:min|max|ideal)?[Hh]eight:\s*" + NUM)),
    ("testo", re.compile(r"\.system\(\s*size:\s*" + NUM)),
    ("durate", re.compile(r"\b(?:duration|response):\s*" + NUM)),
    ("colori", re.compile(r"(Color\(\s*(?:red|hue|white):|Color\(\s*hex:|#[0-9a-fA-F]{6}\b)")),
    ("ombre", re.compile(r"(\.shadow\((?:[^()]|\([^()]*\))*\))")),
    ("livelli", re.compile(r"\.zIndex\(\s*(-?\d+(?:\.\d+)?)")),
    ("font", re.compile(r"\.custom\(\s*\"([^\"]+)\"")),
]
SW_NOME = re.compile(r"\b(?:Tema|Theme|Spazio|Spacing|Metrics|Misure)\.[a-zA-Z]")

# ── Python con Qt (PyQt, PySide): chiamate con numeri; i fogli di stile nelle stringhe passano dal CSS ──
QT_CHIAMATA = re.compile(r"\b(set(?:Fixed|Minimum|Maximum)(?:Size|Width|Height)|resize|QSize|setContentsMargins|setSpacing"
                         r"|set(?:Horizontal|Vertical)Spacing|setPixelSize|setPointSizeF?|setDuration|setZValue)\(([^()]*)\)")
QT_CAT = {"setContentsMargins": "spazi", "setSpacing": "spazi", "setHorizontalSpacing": "spazi", "setVerticalSpacing": "spazi",
          "setPixelSize": "testo", "setPointSize": "testo", "setPointSizeF": "testo", "setDuration": "durate", "setZValue": "livelli"}
QT_FONT = re.compile(r"\b(?:QFont|setFamily)\(\s*[\"']([^\"']+)[\"']\s*(?:,\s*(\d+))?")
QT_COLORE = re.compile(r"\bQColor\(\s*(?:[\"'](#[0-9a-fA-F]{3,8})[\"']|(\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*\d+)?))\s*\)")
QT_IMPORT = re.compile(r"\b(?:PyQt[56]|PySide[26])\b")
NUMERO = re.compile(r"(?<![\w.])-?\d+(?:\.\d+)?(?![\w.])")

# ── CSS ──
CSS_DECL = re.compile(r"(?<![\w-])(-{0,2}[a-z][a-z0-9-]*)\s*:\s*([^;{}]+)")
PX = re.compile(r"(?<![\w.#-])(\d*\.?\d+)px\b")
MS = re.compile(r"(?<![\w.-])(\d*\.?\d+)(ms|s)\b")
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")
FUNZ_COLORE = re.compile(r"(?:rgba?|hsla?)\([^)]*\)")
MEDIA = re.compile(r"\((min|max)-width\s*:\s*(\d*\.?\d+)(px|em|rem)\s*\)")
SVG_LARGO = re.compile(r"<svg\b[^>]*?\swidth=[\"']?(\d*\.?\d+)(?:px)?(?![\w%.])")
SVG_PEZZI = re.compile(r"<svg\b[^>]*>|</svg>|\bstroke-width=[\"']?(\d*\.?\d+)")
SVG_VIEWBOX = re.compile(r"viewBox=[\"']\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+([\d.]+)")


def _illustrazione(tag):
    """Un <svg> largo più di 48 (o in percentuale, o con un viewBox largo senza width) è un disegno, non un'icona."""
    m = re.search(r"\swidth=[\"']?(\d*\.?\d+)(%?)", tag)
    if m: return bool(m.group(2)) or float(m.group(1)) > 48
    v = SVG_VIEWBOX.search(tag)
    return bool(v) and float(v.group(1)) > 48
VAR = re.compile(r"var\(\s*(--[\w-]+)")
IMPORTANTE = re.compile(r"!\s*important")


def colore(v):
    """#abc e #AABBCC sono lo stesso colore: si contano insieme, come fa Project Wallace."""
    v = v.lower()
    if re.fullmatch(r"#[0-9a-f]{3,4}", v): v = "#" + "".join(c * 2 for c in v[1:])
    if v.startswith("#"): return v
    v = re.sub(r"\s*([,/()])\s*", r"\1", re.sub(r"\s+", " ", v))  # rgba(0, 0, 0, 0.2) = rgba(0,0,0,.2)
    return re.sub(r"(?<![\d.])0\.(\d)", r".\1", v)


def tono(v):
    """Ordine dei colori per tinta, poi per luce; i colori non esadecimali in fondo."""
    if not re.fullmatch(r"#[0-9a-f]{6}([0-9a-f]{2})?", v): return (2, 0, 0, v)
    h, l, s = colorsys.rgb_to_hls(*(int(v[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    return (0 if s > .08 else 1, round(h * 12) % 12 if s > .08 else 0, l, v)
def css_cat(prop):
    if prop in ("border-radius",) or prop.endswith("-radius"): return "angoli"
    if prop.startswith(("padding", "margin")) or prop in ("gap", "row-gap", "column-gap", "inset"): return "spazi"
    if prop == "font-size" or prop == "font": return "testo"
    if prop in ("width", "min-width", "max-width", "flex-basis"): return "larghezze"
    if prop in ("height", "min-height", "max-height"): return "altezze"
    if prop == "stroke-width": return "tratti"
    return None


def leggi(cartella, includi=(), icona=None):
    """includi: cartelle da non saltare (docs, mockup); icona: regex delle chiamate d'icona del progetto,
    gruppo 1 la grandezza e gruppo 2 (facoltativo) lo spessore, per esempio 'ic \\S+ (\\d+)(?: ([\\d.]+))?'."""
    trovate = []          # (categoria, valore, file, riga, testo)
    con_nome = Counter()  # categoria -> usi di valori con nome
    file_letti = Counter()
    var = {"decl": {}, "usi": []}  # variabili CSS dichiarate e usate, per trovare i nomi che ripetono il numero
    salta = SALTA - set(includi)
    icona = re.compile(icona) if icona else None
    swift = any(f.endswith(".swift") for r_, c_, ff in os.walk(cartella) for f in ff)
    for radice, cartelle, files in os.walk(cartella):
        cartelle[:] = sorted(c for c in cartelle if c not in salta and not c.startswith("."))
        for f in sorted(files):
            est = os.path.splitext(f)[1].lower()
            if est not in (".swift", ".css", ".scss", ".html", ".qss", ".py"): continue
            if swift and est == ".html": continue  # in un'app Swift le pagine HTML sono prove, non l'app
            p = os.path.join(radice, f)
            rel = os.path.relpath(p, cartella)
            try: righe = open(p, encoding="utf-8", errors="replace").read().split("\n")
            except OSError: continue
            if est == ".py" and not QT_IMPORT.search("\n".join(righe)): continue  # solo i file che usano Qt
            file_letti[est] += 1
            if est == ".swift": _swift(righe, rel, trovate, con_nome)
            elif est == ".py": _python(righe, rel, trovate, con_nome, var)
            else: _css(righe, rel, trovate, con_nome, est == ".html", var)
            if est == ".html" or icona: _icone(righe, rel, trovate, icona, est == ".html")
    _nomi_numero(var, trovate, con_nome)
    return trovate, con_nome, file_letti


def _icone(righe, rel, trovate, icona, e_html):
    """Grandezze e spessori delle icone scritti nel markup (<svg width="16" stroke-width="2">) o passati a un aiuto del progetto.
    I tratti dentro un'illustrazione (copertine, disegni) non sono tratti d'icona: non si contano."""
    disegno = False
    for n, r in enumerate(righe, 1):
        if e_html:
            for x in SVG_LARGO.findall(r):
                # più larga è un'illustrazione o un logo; larga 0 è il foglio nascosto dei <symbol>
                if 0 < float(x) <= 48: trovate.append(("icone", float(x), rel, n, r.strip()))
            for m in SVG_PEZZI.finditer(r):
                if m.group(0).startswith("<svg"):
                    disegno = _illustrazione(m.group(0))
                    t = re.search(r"\bstroke-width=[\"']?(\d*\.?\d+)", m.group(0))  # il tratto scritto sull'<svg> stesso
                    if t and not disegno: trovate.append(("tratti", float(t.group(1)), rel, n, r.strip()))
                elif m.group(0) == "</svg>": disegno = False
                elif not disegno: trovate.append(("tratti", float(m.group(1)), rel, n, r.strip()))
        for m in (icona.finditer(r) if icona else ()):
            for cat, x in zip(("icone", "tratti"), m.groups()):
                if x: trovate.append((cat, float(x), rel, n, r.strip()))


def _nomi_numero(var, trovate, con_nome):
    """--f15: 15px è un numero con un altro nome, non un valore del sistema: si conta a parte e non fra i valori con nome."""
    def ripete(nome, val):
        # anche con un piccolo scarto: in un'app --f15 vale 0.882rem, cioè 14,1px
        m = re.fullmatch(r"\s*(\d*\.?\d+)(px|ms|s|rem|em)?\s*", val)
        if not m: return False
        v = float(m.group(1)) * {"rem": REM, "em": REM, "s": 1000}.get(m.group(2), 1)
        return any(abs(float(k) - v) <= .1 * max(float(k), v) for k in re.findall(r"\d+(?:\.\d+)?", nome))
    cattivi = {n for n, v in var["decl"].items() if ripete(n, v)}
    tolti = set()
    for cat, nomi, rel, n, testo in var["usi"]:
        for nome in nomi:
            if nome in cattivi:
                trovate.append(("nomi-numero", nome, rel, n, testo))
                if cat and (rel, n, testo, cat) not in tolti:
                    tolti.add((rel, n, testo, cat)); con_nome[cat] -= 1


def _swift(righe, rel, trovate, con_nome):
    commento = False
    for n, r in enumerate(righe, 1):
        s = r
        if commento:
            if "*/" not in s: continue
            s, commento = s.split("*/", 1)[1], False
        if "/*" in s and "*/" not in s.split("/*", 1)[1]:
            s, commento = s.split("/*", 1)[0], True
        s = re.sub(r"(?<!:)//.*", "", s)
        con_nome["swift"] += len(SW_NOME.findall(s))
        for cat, rx in SW:
            for m in rx.finditer(s):
                v = m.group(1)
                if cat in STRINGHE:
                    v = " ".join(v.split())
                elif float(v) == 0: continue
                trovate.append((cat, v if cat in STRINGHE else float(v), rel, n, r.strip()))


def _senza_commento(r):
    """Toglie il commento # di una riga di Python, ma non un # dentro una stringa ("#aabbcc", "# titolo")."""
    for m in re.finditer("#", r):
        prima = r[:m.start()]
        dopo = r[m.end():m.end() + 1]
        if prima.count('"') % 2 == 0 and prima.count("'") % 2 == 0 and (dopo in " \t" or not prima.strip()):
            return prima  # "#aabbcc" in un foglio di stile su più righe non è un commento
    return r


def _python(righe, rel, trovate, con_nome, var):
    senza = []
    for r in righe:
        s = _senza_commento(r)
        senza.append(s)
        con_nome["swift"] += len(SW_NOME.findall(s))  # stessa conta dei valori con nome (Tema.Spazio…)
    for n, (r, s) in enumerate(zip(righe, senza), 1):
        for m in QT_CHIAMATA.finditer(s):
            nome = m.group(1)
            for i, arg in enumerate(m.group(2).split(",")):
                if not NUMERO.fullmatch(arg.strip()): continue  # solo i numeri scritti: setFixedSize(w, 30) conta 30
                v = float(arg)
                # setFixedSize(w, h), resize, QSize: prima la larghezza, poi l'altezza
                cat = QT_CAT.get(nome) or ("altezze" if nome.endswith("Height") or (not nome.endswith("Width") and i == 1) else "larghezze")
                if v == 0 and cat != "livelli": continue
                trovate.append((cat, v / 1000 if cat == "durate" else v, rel, n, r.strip()))  # Qt: millisecondi
        for m in QT_FONT.finditer(s):
            trovate.append(("font", m.group(1), rel, n, r.strip()))
            if m.group(2): trovate.append(("testo", float(m.group(2)), rel, n, r.strip()))
        for m in QT_COLORE.finditer(s):
            trovate.append(("colori", colore(m.group(1) or "rgb(" + m.group(2) + ")"), rel, n, r.strip()))
    _css(senza, rel, trovate, con_nome, False, var)  # setStyleSheet("padding: 8px; …") e QSS nelle stringhe


def _togli_commenti_css(r, aperto):
    """Rimuove /* ... */ da una riga CSS, restituendo (riga pulita, commento ancora aperto)."""
    out, i = [], 0
    while i < len(r):
        if aperto:
            fine = r.find("*/", i)
            if fine < 0: return "".join(out), True
            i, aperto = fine + 2, False
        else:
            inizio = r.find("/*", i)
            if inizio < 0: out.append(r[i:]); break
            out.append(r[i:inizio])
            i, aperto = inizio + 2, True
    return "".join(out), aperto


def _css(righe, rel, trovate, con_nome, e_html, var):
    in_style, commento = not e_html, False
    for n, r in enumerate(righe, 1):
        if e_html:
            if "<style" in r: in_style = True
            if not in_style: continue
            chiude = "</style" in r
        else:
            chiude = False
        r_orig = r
        r, commento = _togli_commenti_css(r, commento)
        if chiude: in_style, commento = False, False
        con_nome["!important"] += len(IMPORTANTE.findall(r))
        if "@media" in r:
            for lato, x, un in MEDIA.findall(r):
                px = float(x) * (16 if un != "px" else 1)
                trovate.append(("breakpoint", f"{lato} {fmt(px)}px", rel, n, r_orig.strip()))
        for m in CSS_DECL.finditer(r):
            prop, val = m.group(1).lower(), m.group(2)
            if r[m.end():m.end() + 1] == "{": continue  # è un selettore (li:not(#fab){…}), non una dichiarazione
            if prop.startswith("--"):
                var["decl"][prop] = val
                continue  # le variabili sono i valori con nome: non si contano come misure a mano
            if "var(" in val:
                cat = css_cat(prop) or ("durate" if prop.startswith(("transition", "animation")) else
                                        "colonne" if prop == "grid-template-columns" else None)
                if cat: con_nome[cat] += 1
                var["usi"].append((cat, VAR.findall(val), rel, n, r_orig.strip()))
            if prop == "grid-template-columns":
                if PX.search(re.sub(r"var\([^)]*\)", "", val)):
                    trovate.append(("colonne", " ".join(IMPORTANTE.sub("", val).split()), rel, n, r_orig.strip()))
                continue
            if prop.startswith(("transition", "animation")):
                for x, u in MS.findall(val):
                    trovate.append(("durate", float(x) / (1000 if u == "ms" else 1), rel, n, r_orig.strip()))
                continue
            if "url(" not in val:
                for h in HEX.findall(val) + FUNZ_COLORE.findall(val):
                    if "var(" not in h: trovate.append(("colori", colore(h), rel, n, r_orig.strip()))
            pulito = " ".join(IMPORTANTE.sub("", val).split()).lower()
            if prop in ("box-shadow", "text-shadow") and "var(" not in val and pulito not in ("none", "inherit", "initial", "unset"):
                trovate.append(("ombre", pulito, rel, n, r_orig.strip()))
            if prop == "z-index" and re.fullmatch(r"-?\d+", pulito):
                trovate.append(("livelli", float(pulito), rel, n, r_orig.strip()))
            if prop == "font-family" and "var(" not in val:
                trovate.append(("font", pulito.replace("'", '"'), rel, n, r_orig.strip()))
            cat = css_cat(prop)
            if cat:
                for x in PX.findall(val):
                    if float(x) == 0: continue
                    trovate.append((cat, float(x), rel, n, r_orig.strip()))


def scala(u):
    return [(f"spazio-{n}", n * u) for n in (1, 2, 3, 4, 5, 6, 8, 12)]


def gradino(v, u):
    nome, g = min(scala(u), key=lambda t: (abs(t[1] - v), t[1]))
    return nome, g


TABELLA = ("angoli", "spazi", "altezze", "larghezze", "testo", "durate", "livelli", "breakpoint", "icone", "tratti", "ombre")


def tabella(percorso):
    """Dal tokens.json del pannello: i valori ammessi per ogni voce, in px (durate in secondi).
    Una voce che i token non nominano non si giudica: token vecchi senza durate non mettono fuori tutte le durate."""
    with open(percorso, encoding="utf-8") as f: j = json.load(f)
    if not isinstance(j, dict): raise ValueError("il file non è un oggetto di token")
    def num(x):
        m = re.fullmatch(r"\s*(-?\d*\.?\d+)\s*(px|rem|em|ms|s)?\s*", str(x.get("$value", ""))) if isinstance(x, dict) else None
        if not m: return None
        return float(m.group(1)) / 1000 if m.group(2) == "ms" else float(m.group(1)) * {"rem": REM, "em": REM}.get(m.group(2), 1)  # ms come nel CSS: / 1000
    ogg = lambda x: x if isinstance(x, dict) else {}  # un token scritto a mano può avere liste o stringhe al posto dei gruppi
    T = defaultdict(set)
    def metti(cat, x):
        if (v := num(x)) is not None: T[cat].add(v)
    for v in ogg(j.get("spazio")).values(): metti("spazi", v)
    for m, v in ogg(j.get("griglia")).items(): metti({"barra": "larghezze"}.get(m, "spazi"), v)
    for cl in ogg(j.get("classi")).values():
        for m, v in ogg(cl).items():
            for cat in {"angolo": ["angoli"], "spazio": ["spazi"], "corpo": ["testo"], "larghezza": ["larghezze"],
                        "altezza": ["altezze", "larghezze"], "altezza-dito": ["altezze", "larghezze"]}.get(m, []): metti(cat, v)  # un tondo è largo quanto è alto
    for v in ogg(j.get("corpo")).values(): metti("testo", v)
    for v in ogg(j.get("larghezza")).values(): metti("larghezze", v)
    for v in ogg(j.get("tocco")).values(): metti("altezze", v); metti("larghezze", v)
    for v in ogg(j.get("durata")).values(): metti("durate", v)
    for v in ogg(j.get("livello")).values(): metti("livelli", v)
    for v in ogg(j.get("rottura")).values(): metti("breakpoint", v)
    # con un gruppo ombra nei token, un'ombra si scrive solo come var(--ombra-…): ogni ombra scritta per esteso è fuori
    if ogg(j.get("ombra")): T["ombre"] = set()
    for m, v in ogg(j.get("icona")).items():
        if m.endswith("-tratto"): metti("tratti", v)
        elif m != "tratto":
            for cat in ("icone", "altezze", "larghezze"): metti(cat, v)  # .ic{width:16px;height:16px}
    return dict(T)


# sempre ammessi, con o senza token: zero, il filetto da 1, il passo di 2 dentro i controlli piccoli,
# e 0.01ms o 1e-05s, il movimento spento di «riduci movimento»
SEMPRE = {"angoli": {0.0}, "spazi": {0.0, 1.0, 2.0}, "altezze": {0.0, 1.0}, "larghezze": {0.0, 1.0}, "durate": {0.0}, "livelli": {0.0}}


def sempre(cat, v):
    return not isinstance(v, str) and (v in SEMPRE.get(cat, ()) or (cat == "durate" and v < .02))


def in_tabella(cat, v, T):
    if cat == "breakpoint": v = float(re.search(r"\d*\.?\d+", v).group())
    # un angolo grandissimo (999px, 9999px) è un tondo pieno: una scelta voluta, non un valore a caso
    # max-width: 519.98px è il 520 dei token meno un soffio (così due regole non si sovrappongono);
    return (v in T[cat] or sempre(cat, v) or (cat == "angoli" and v >= 999)
            or (cat == "breakpoint" and any(abs(v - t) <= .05 for t in T[cat])))


def fmt(v):
    if isinstance(v, str): return v
    return str(int(v)) if v == int(v) else f"{v:g}"


def riassunto(trovate, con_nome, u, T=None):
    per = defaultdict(list)
    for t in trovate: per[t[0]].append(t)
    out = {}
    for cat in CATEGORIE:
        L = per.get(cat, [])
        c = Counter(t[1] for t in L)
        out[cat] = {
            "usi": len(L), "diversi": len(c), "con_nome": con_nome.get(cat, 0),
            # a mano davvero: senza i valori sempre ammessi e senza le rotture dei token (una @media non accetta var())
            "a_mano": sum(1 for t in L if not sempre(cat, t[1]) and not (cat == "breakpoint" and T and cat in T and in_tabella(cat, t[1], T))),
            "valori": [{"valore": fmt(v), "usi": k,
                        "gradino": (gradino(v, u) if cat == "spazi" and not isinstance(v, str) and not T else None),
                        "tabella": (in_tabella(cat, v, T) if T and cat in T and (cat in ("breakpoint", "ombre") or not isinstance(v, str)) else None),
                        "dove": [f"{t[2]}:{t[3]}" for t in L if t[1] == v][:40]}
                       for v, k in sorted(c.items(), key=lambda x: tono(x[0]) if cat == "colori" else (isinstance(x[0], str), x[0]))],
        }
    if T: out["fuori tabella"] = {c: [v["valore"] for v in out[c]["valori"] if v["tabella"] is False] for c in TABELLA if c in T}
    return out


CSS_PAGINA = """
:root{color-scheme:light dark;--carta:light-dark(#fcfbf9,#1b1a18);--nero:light-dark(#33322f,#ecebe6);--piano:light-dark(#6b6a66,#a3a19a);--linea:light-dark(#e4e1d9,#33312d);--velo:light-dark(#f3f1ea,#26241f);--blu:light-dark(#2f5fa8,#86aef0);--rosso:light-dark(#b3412b,#f08f78);--verde:light-dark(#2f7a4f,#7cc79b);--ocra:light-dark(#9a6a00,#e0b252)}
*{box-sizing:border-box}body{margin:0;background:var(--carta);color:var(--nero);font:400 16px/1.45 Jost,-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif}
main{max-width:980px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:26px;font-weight:500;margin:0}h2{font-size:19px;font-weight:500;margin:0}
.sotto{color:var(--piano);margin:4px 0 22px}
.cifre{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:26px}
.cifra{border:1px solid var(--linea);border-radius:12px;padding:12px 14px}.cifra b{display:block;font-size:28px;font-weight:500;font-variant-numeric:tabular-nums}.cifra span{color:var(--piano);font-size:14px}
section{border-top:1px solid var(--linea);padding:18px 0 10px}
.testa{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px}.testa small{color:var(--piano);font-size:14px}
.r summary{display:grid;grid-template-columns:64px 1fr 50px 118px;gap:12px;align-items:center;font-size:14.5px;padding:5px 6px;border-radius:8px;cursor:pointer;list-style:none}
.r summary::-webkit-details-marker{display:none}
.r summary:hover{background:var(--velo)}
.r .v{font-variant-numeric:tabular-nums;font-weight:500;text-align:end}.r .n{color:var(--piano);font-variant-numeric:tabular-nums;text-align:end}
.bar{height:10px;border-radius:5px;background:var(--blu);min-width:3px}
.g{font-size:13px;color:var(--verde)}.g.sposta{color:var(--ocra)}
.r code{display:block;margin:2px 0 10px 82px;font:12.5px/1.6 ui-monospace,"SF Mono",Menlo,monospace;color:var(--piano);white-space:pre-wrap;word-break:break-all}
.aiuto{font-size:13.5px;color:var(--piano);margin:-4px 0 8px}
@media(max-width:560px){.r summary{grid-template-columns:44px 1fr 40px;gap:8px}.r .g{grid-column:2/-1;margin-top:-4px}.r code{margin-left:52px}.cifre{grid-template-columns:1fr 1fr}}
.nota{background:var(--velo);border-radius:10px;padding:10px 14px;font-size:14.5px;margin:6px 0 14px}
.vuoto{color:var(--piano);font-size:14.5px}
.sw{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:6px;box-shadow:inset 0 0 0 1px rgb(0 0 0/.15)}
.r.lungo summary{grid-template-columns:minmax(0,1fr) 120px 50px}.r.lungo .v{text-align:start;font-weight:400;font-size:13.5px;font-family:ui-monospace,"SF Mono",Menlo,monospace;overflow-wrap:anywhere}.r.lungo code{margin-left:6px}
.r.colore summary{grid-template-columns:210px 1fr 50px}.r.colore .v{text-align:start;font-weight:400;font-variant-numeric:tabular-nums;font-family:ui-monospace,"SF Mono",Menlo,monospace;font-size:13.5px}.r.colore code{margin-left:6px}
"""


def pagina(nome, cartella, R, u, file_letti, nomi_swift=0, token=None):
    tot = sum(R[c]["usi"] for c in CATEGORIE)
    nomi = sum(R[c]["con_nome"] for c in CATEGORIE) + nomi_swift
    importanti = R.get("!important", 0)
    sp = R["spazi"]
    h = [f"<!DOCTYPE html><html lang='it'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
         f"<title>Misure di {html.escape(nome)}</title><style>{CSS_PAGINA}</style></head><body><main>",
         f"<h1>Misure di {html.escape(nome)}</h1>",
         f"<p class='sotto'>{date.today():%d/%m/%Y} · {html.escape(cartella)} · {', '.join(f'{k} {e}' for e, k in sorted(file_letti.items())) or 'nessun file'}</p>",
         "<div class='cifre'>",
         f"<div class='cifra'><b>{tot}</b><span>misure scritte a mano</span></div>",
         f"<div class='cifra'><b>{sp['diversi']}</b><span>spazi diversi (la scala ne ha 8)</span></div>",
         f"<div class='cifra'><b>{R['angoli']['diversi']}</b><span>angoli diversi</span></div>",
         f"<div class='cifra'><b>{R['colori']['diversi']}</b><span>colori diversi</span></div>",
         f"<div class='cifra'><b>{nomi}</b><span>usi di valori con nome</span></div>",
         (f"<div class='cifra'><b>{importanti}</b><span>!important nel CSS</span></div>" if importanti else ""),
         (f"<div class='cifra'><b>{sum(len(x) for x in R['fuori tabella'].values())}</b><span>valori fuori dalla tabella per classe</span></div>" if token else ""),
         "</div>",
         f"<p class='nota'>Scala del pannello con unità {u}: " + " · ".join(f"{n} {g}" for n, g in scala(u)) +
         ". Per gli spazi la colonna a destra dice in quale gradino cadrebbe ogni valore: in verde se c'è già, in ocra se va spostato.</p>"
         if not token else
         f"<p class='nota'>Sistema di misure da {html.escape(token)}: per ogni voce che i token nominano la colonna a destra dice se il valore "
         "è nella tabella (verde) o fuori (ocra). Un valore fuori va portato a una classe, o diventa una riga nuova della tabella.</p>"]
    for cat, titolo in CATEGORIE.items():
        d = R[cat]
        unici = f" · {round(100 * d['diversi'] / d['usi'])}% unici" if d["usi"] else ""  # come lo «uniqueness ratio» di Project Wallace: più basso, più riuso
        h.append(f"<section><div class='testa'><h2>{titolo}</h2><small>{d['usi']} usi · {d['diversi']} valori diversi{unici}"
                 + (f" · {d['con_nome']} con nome" if d["con_nome"] else "") + "</small></div>")
        if not d["valori"]:
            h.append("<p class='vuoto'>Nessuna misura scritta a mano.</p></section>"); continue
        mx = max(v["usi"] for v in d["valori"])
        h.append("<div class='tab'>")
        if cat == "spazi": h.append("<p class='aiuto'>Clic su un valore per vedere file e riga.</p>")
        if cat == "colori": h.append("<p class='aiuto'>In ordine di tinta: colori vicini e quasi uguali di solito sono lo stesso colore scritto due volte.</p>")
        for v in d["valori"]:
            g = ""
            if v["gradino"]:
                n_, gg = v["gradino"]; ok = fmt(gg) == v["valore"]
                g = f"<span class='g{'' if ok else ' sposta'}'>{n_} {fmt(gg)}{'' if ok else ' ←'}</span>"
            if v.get("tabella") is not None:
                g = f"<span class='g{'' if v['tabella'] else ' sposta'}'>{'in tabella' if v['tabella'] else 'fuori tabella ←'}</span>"
            sw = f"<i class='sw' style='background:{html.escape(v['valore'])}'></i>" if cat == "colori" else ""
            lungo = " lungo" if cat in ("ombre", "font", "breakpoint", "colonne", "nomi-numero") else " colore" if cat == "colori" else ""
            h.append(f"<details class='r{lungo}'><summary><span class='v'>{sw}{html.escape(v['valore'])}</span><span><span class='bar' style='display:block;width:{max(2, v['usi'] / mx * 100):.0f}%'></span></span>"
                     f"<span class='n'>{v['usi']}×</span>{g or '<span></span>'}</summary>"
                     f"<code>{html.escape(chr(10).join(v['dove']))}</code></details>")
        h.append("</div></section>")
    h.append("</main></body></html>")
    return "".join(h)


def main():
    a = argparse.ArgumentParser(description="Trova le misure scritte a mano in un progetto Swift, web o Python con Qt.")
    a.add_argument("cartella")
    a.add_argument("--unita", type=float, default=4, help="unità della scala degli spazi (predefinita 4)")
    a.add_argument("--token", help="tokens.json del pannello: segna i valori fuori dal sistema di misure")
    a.add_argument("--includi", default="", help="cartelle da leggere anche se di solito si saltano, separate da virgole (docs,mockup)")
    a.add_argument("--icona", help="regex delle chiamate d'icona del progetto: gruppo 1 la grandezza, gruppo 2 lo spessore")
    a.add_argument("--severo", action="store_true", help="esce con 1 se un valore è fuori dai token o un nome ripete il numero")
    a.add_argument("--prima", help="conto salvato con --json: esce con 1 se una voce ha più misure a mano di allora")
    a.add_argument("--out", help="file HTML del rapporto (predefinito: misure-<nome>.html nella cartella corrente; con --json nessuno)")
    a.add_argument("--rem", type=float, default=16, help="px di 1rem, la font-size di :root (predefinito 16)")
    a.add_argument("--json", action="store_true", help="scrive anche il riassunto in JSON sullo standard output")
    x = a.parse_args()
    global REM
    REM = x.rem
    cart = os.path.abspath(os.path.expanduser(x.cartella))
    if not os.path.isdir(cart):
        sys.exit(f"Cartella non trovata: {cart}")
    nome = os.path.basename(cart.rstrip(os.sep))
    try: trovate, con_nome, letti = leggi(cart, [c for c in x.includi.split(",") if c], x.icona)
    except re.error as e: sys.exit(f"--icona non è una regex valida: {e}")
    if x.severo and not x.token: sys.exit("--severo vuole anche --token: senza token non si sa che cosa è fuori dal sistema")
    T = None
    if x.token:
        try: T = tabella(os.path.expanduser(x.token))
        except (OSError, ValueError) as e: sys.exit(f"Token non leggibili: {e}")
    R = riassunto(trovate, con_nome, x.unita, T)
    R["!important"] = con_nome.get("!important", 0)
    R_nomi = con_nome.get("swift", 0)
    strumento = {"versione": VERSIONE, "opzioni": {"unita": x.unita, "rem": REM, "icona": x.icona, "includi": x.includi, "token": bool(x.token)}}
    if x.out or not x.json:
        out = x.out or f"misure-{re.sub(r'[^A-Za-z0-9_-]+', '-', nome)}.html"
        with open(out, "w", encoding="utf-8") as f:
            f.write(pagina(nome, cart, R, x.unita, letti, R_nomi, x.token))
        print(f"Rapporto: {os.path.abspath(out)}", file=sys.stderr)
    if x.json:
        print(json.dumps({c: {k: R[c][k] for k in ("usi", "a_mano", "diversi", "con_nome")} | {"valori": [(v["valore"], v["usi"]) for v in R[c]["valori"]]} for c in CATEGORIE} | {"!important": R["!important"]} | ({"fuori tabella": R["fuori tabella"]} if T else {}) | {"strumento": strumento}, ensure_ascii=False))
    print(f"1rem = {fmt(REM)}px", file=sys.stderr)
    errori = []
    if x.severo:
        errori += [f"{c} fuori dai token: {', '.join(v)}" for c, v in R["fuori tabella"].items() if v]
        if R["nomi-numero"]["usi"]: errori.append("nomi che ripetono il numero: " + ", ".join(v["valore"] for v in R["nomi-numero"]["valori"]))
    if x.prima:
        try:
            with open(os.path.expanduser(x.prima), encoding="utf-8") as f: P = json.load(f)
        except (OSError, ValueError) as e: sys.exit(f"Conto di prima non leggibile: {e}")
        if P.get("strumento") != strumento:
            print(f"Attenzione: il conto salvato viene da {P.get('strumento') or 'un misuratore senza versione (prima del 2026-12-20b)'}, "
                  f"oggi {strumento}: il confronto può non tornare; riscrivi il conto con --json", file=sys.stderr)
        # conti nuovi: a_mano; conti salvati prima del 20/12: usi (che contano anche gli zeri, quindi il confronto è più largo)
        chiave = lambda c: "a_mano" if "a_mano" in P[c] else "usi"
        errori += [f"{c}: {R[c][chiave(c)]} misure a mano, prima {P[c][chiave(c)]}" for c in CATEGORIE
                   if isinstance(P.get(c), dict) and R[c][chiave(c)] > P[c].get(chiave(c), 0)]
        if isinstance(P.get("dimensioni"), dict) and "altezze" not in P:  # conto salvato prima che altezze e larghezze si separassero
            d = R["altezze"]["usi"] + R["larghezze"]["usi"]
            if d > P["dimensioni"].get("usi", 0): errori.append(f"altezze e larghezze: {d} misure a mano, prima {P['dimensioni']['usi']} dimensioni")
    if errori:
        print("Controllo non passato:\n- " + "\n- ".join(errori), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
