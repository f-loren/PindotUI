#!/usr/bin/env python3
"""Generatore: dal tokens.json (DTCG) del sistema di misure escono le variabili CSS, l'enum Swift e il front matter
del DESIGN.md, così la fonte dei valori è una sola.

Uso:  python3 genera.py tokens.json [--css tema.css] [--swift Tema.swift] [--design DESIGN.md] [--controlla] [--rem 16]
Senza file d'uscita scrive il CSS sullo standard output. --design riscrive nel front matter solo colors, typography,
rounded e spacing, voce per voce, e lascia il resto. --controlla non scrive: esce con 1 se un file non è quello che verrebbe dai token.
Nomi: classi.pulsante.altezza → --pulsante-altezza e Tema.Pulsante.altezza; spazio.4 → --spazio-4 e Tema.Spazio.s4.
Nessuna dipendenza.
"""
import argparse, json, re, sys

REM = 16  # px di 1rem, cioè la font-size di :root (--rem): conta per i valori in rem portati in Swift


def foglie(j, via=()):
    """I token in ordine: (percorso senza «classi», token). Le chiavi che cominciano con $ non sono token."""
    for k, v in j.items():
        if k.startswith("$") or not isinstance(v, dict): continue
        p = via + (k,) if via or k != "classi" else via
        if "$value" in v: yield p, v
        else: yield from foglie(v, p)


def indice(j):
    return {".".join(p): t for p, t in foglie(j)}


def alias(v):
    m = re.fullmatch(r"\{([^{}]+)\}", v) if isinstance(v, str) else None
    return m.group(1).removeprefix("classi.") if m else None


def misura(v):
    """«16px», 16 o {"value": 16, "unit": "px"} (DTCG 2025) → «16px»."""
    if isinstance(v, dict) and "value" in v: return f"{v['value']}{v.get('unit', '')}"
    return str(v)


def css_valore(t):
    v, tipo = t["$value"], t.get("$type")
    if (a := alias(v)): return f"var(--{a.replace('.', '-')})"
    if tipo == "cubicBezier" and isinstance(v, list): return f"cubic-bezier({', '.join(map(str, v))})"
    if tipo == "transition" and isinstance(v, dict):
        c = v.get("timingFunction")
        return " ".join(x for x in (misura(v.get("duration", "0ms")), f"cubic-bezier({', '.join(map(str, c))})" if isinstance(c, list) else c,
                                     misura(v.get("delay", "0ms"))) if x)
    if tipo == "shadow":
        ombre = v if isinstance(v, list) else [v]
        return ", ".join(" ".join(misura(o.get(k, "0px")) for k in ("offsetX", "offsetY", "blur", "spread")) + f" {o.get('color', '')}".rstrip()
                         for o in ombre)
    if tipo == "fontFamily" and isinstance(v, list): return ", ".join(f'"{f}"' if " " in f else f for f in v)
    if isinstance(v, (dict, list)): return None
    return misura(v)


def css(j):
    righe, salti = [], []
    for p, t in foglie(j):
        v = css_valore(t)
        if v is None: salti.append(".".join(p)); continue
        righe.append(f"  --{'-'.join(p)}: {v};")
    # col dito (pointer: coarse, non la larghezza: un portatile col tocco è largo) l'altezza di una classe diventa la sua altezza-dito
    dito = [f"    --{p[0]}-altezza: var(--{p[0]}-altezza-dito);" for p, _ in foglie(j.get("classi", {})) if p[1:] == ("altezza-dito",)]
    dito = "\n@media (pointer: coarse) {\n  :root {\n" + "\n".join(dito) + "\n  }\n}" if dito else ""
    nota = f"\n/* non tradotti: {', '.join(salti)} */" if salti else ""
    return f"/* Generato da genera.py dal tokens.json: si cambia il token, non questo file. */\n:root {{\n" + "\n".join(righe) + "\n}" + dito + nota + "\n"


def cammello(s):
    a = re.split(r"[-_ ]+", s)
    return a[0] + "".join(x[:1].upper() + x[1:] for x in a[1:])


def enum(g):
    c = cammello(g)
    return c[:1].upper() + c[1:]


def swift_nome(p0, resto):
    n = cammello("-".join(resto))
    return p0[0].lower() + n if n[:1].isdigit() else n  # spazio.4 → s4: un nome Swift non comincia con una cifra


def numero(v):
    m = re.fullmatch(r"\s*(-?\d*\.?\d+)\s*(px|rem|em|ms|s)?\s*", misura(v))
    if not m: return None
    n = float(m.group(1)) * {"rem": REM, "em": REM}.get(m.group(2), 1)
    return n / 1000 if m.group(2) == "ms" else n, m.group(2)


def swift_valore(t, nomi):
    v, tipo = t["$value"], t.get("$type")
    if (a := alias(v)):
        p = a.split(".")
        return f"Tema.{enum(p[0])}.{swift_nome(p[0], p[1:])}" if a in nomi else None, None
    if tipo == "color" and isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?", v):
        r, g, b = (int(v[i:i + 2], 16) / 255 for i in (1, 3, 5))
        o = int(v[7:9], 16) / 255 if len(v) == 9 else 1
        return f"Color(red: {r:.3f}, green: {g:.3f}, blue: {b:.3f}" + (f", opacity: {o:.3f})" if o < 1 else ")"), "Color"
    if tipo == "fontWeight":
        pesi = {100: "ultraLight", 200: "thin", 300: "light", 400: "regular", 500: "medium", 600: "semibold", 700: "bold", 800: "heavy", 900: "black"}
        return (f".{pesi[v]}", "Font.Weight") if v in pesi else (None, None)
    if tipo == "fontFamily": return json.dumps(v[0] if isinstance(v, list) else v), "String"
    n = numero(v) if not isinstance(v, (dict, list)) or "value" in v else None
    if n is None: return None, None
    f = f"{n[0]:g}"
    return f, ("TimeInterval" if tipo == "duration" else "CGFloat")


def swift(j):
    nomi, gruppi, salti = indice(j), {}, []
    for p, t in foglie(j):
        if len(p) < 2: salti.append(".".join(p)); continue
        v, tipo = swift_valore(t, {k.removeprefix("classi.") for k in nomi})
        if v is None: salti.append(".".join(p)); continue
        gruppi.setdefault(p[0], []).append(f"        static let {swift_nome(p[0], p[1:])}{': ' + tipo if tipo and tipo != 'Color' else ''} = {v}")
    corpo = "\n".join(f"    enum {enum(g)} {{\n" + "\n".join(r) + "\n    }" for g, r in gruppi.items())
    nota = f"\n// Non tradotti: {', '.join(salti)}" if salti else ""
    return ("// Generato da genera.py dal tokens.json: si cambia il token, non questo file.\n"
            "// Nelle viste Tema.Pulsante.altezza, mai un numero. Durate in secondi.\nimport SwiftUI\n\nenum Tema {\n" + corpo + "\n}\n" + nota)


def front_matter(j):
    """Le chiavi del formato DESIGN.md (colors, typography, rounded, spacing) dai gruppi colore, corpo, classi.*.angolo, spazio:
    {chiave: [(voce, righe)]}."""
    I = {".".join(p): t["$value"] for p, t in foglie(j)}
    def val(k):
        v = I.get(k)
        while (a := alias(v)) and a in I: v = I[a]
        return misura(v) if v is not None else None
    q = lambda v: json.dumps(v, ensure_ascii=False)
    fam = I.get("carattere.famiglia")
    fam = ", ".join(fam) if isinstance(fam, list) else fam
    out = {"colors": [], "typography": [], "rounded": [], "spacing": []}
    for k in I:
        g, _, n = k.partition(".")
        if g == "colore": out["colors"].append((n, [f"  {n}: {q(val(k))}"]))
        elif g == "spazio": out["spacing"].append((n, [f"  \"{n}\": {q(val(k))}"]))
        elif n == "angolo": out["rounded"].append((g, [f"  {g}: {q(val(k))}"]))
        elif g == "corpo":
            righe = [f"  {n}:"] + ([f"    fontFamily: {q(fam)}"] if fam else []) + [f"    fontSize: {q(val(k))}"]
            if f"peso.{n}" in I: righe.append(f"    fontWeight: {val('peso.' + n)}")
            if f"interlinea.{n}" in I: righe.append(f"    lineHeight: {q(val('interlinea.' + n))}")
            out["typography"].append((n, righe))
    return {c: v for c, v in out.items() if v}


def _nota(r):
    """Il commento in fondo a una riga YAML (fuori dalle virgolette), o ""."""
    q = None
    for i, c in enumerate(r):
        if q: q = None if c == q else q
        elif c in "\"'": q = c
        elif c == "#" and i and r[i - 1] in " \t": return r[len(r[:i].rstrip()):]
    return ""


def blocchi(righe, rientro):
    """Divide righe YAML in blocchi che cominciano con una chiave a quel rientro: [[chiave o None, righe]].
    Righe vuote e commenti non più rientrati della chiave fanno blocco da sé (chiave None), così restano."""
    out = []
    for r in righe:
        m = re.match(" " * rientro + r"([^\s#][^:]*):", r)
        sciolta = not r.strip() or r.lstrip().startswith("#") and len(r) - len(r.lstrip()) <= rientro
        if m: out.append([m.group(1).strip().strip('"\''), [r]])
        elif sciolta or not out: out.append([None, [r]])
        else: out[-1][1].append(r)
    return out


def fondi(vecchie, nuove, rientro, passo, via, avvisi):
    """Fonde righe YAML chiave per chiave: le chiavi nuove sostituiscono quelle con lo stesso nome (e, se hanno figli,
    si fondono un livello più giù: fontFeature resta), quelle che mancano si aggiungono, le altre restano."""
    vb, nb = blocchi(vecchie, rientro), dict((k, r) for k, r in blocchi(nuove, rientro))
    out = []
    for k, righe in vb:
        if k in nb:
            n = nb.pop(k)
            if len(n) > 1 and len(righe) > 1: out += n[:1] + fondi(righe[1:], n[1:], rientro + passo, passo, via + [k], None)
            else: out += [n[0] + _nota(righe[0])] + n[1:] if len(n) == 1 else n
        else:
            if k is not None and avvisi is not None: avvisi.append(".".join(via + [k]))
            out += righe
    return out + [r for righe in nb.values() for r in righe]


def design(testo, chiavi, avvisi=None):
    """Riscrive nel front matter le voci che vengono dai token; le altre voci e le altre chiavi (name, components…) restano.
    In avvisi le voci rimaste che i token non hanno: di solito valori rimasti indietro."""
    avvisi = [] if avvisi is None else avvisi
    m = re.match(r"---\n(.*?)\n---\n?", testo, re.S)
    fm, resto = (m.group(1), testo[m.end():]) if m else ("", "\n" + testo)
    righe = fm.split("\n") if fm else []
    # il rientro del file (2 o 4 spazi): le righe generate, scritte a 2, si adeguano
    passo = next((len(r) - len(r.lstrip(" ")) for r in righe if r.startswith(" ") and r.strip() and not r.lstrip().startswith("#")), 2)
    tutto = blocchi(righe, 0)
    for c, voci in chiavi.items():
        nuove = [re.sub(r"^( *)", lambda x: " " * (len(x.group(1)) // 2 * passo), r) for _, rr in voci for r in rr]
        b = next((b for b in tutto if b[0] == c), None)
        if not b: tutto.append([c, [f"{c}:"] + nuove])
        elif re.match(r"[^:]*:\s*[^\s#]", b[1][0]): avvisi.append(f"{c} (scritto in una riga: non toccato, riscrivilo a blocchi)")
        else: b[1] = b[1][:1] + fondi(b[1][1:], nuove, passo, passo, [c], avvisi)
    return "---\n" + "\n".join(r for b in tutto for r in b[1]) + "\n---\n" + resto


def main():
    a = argparse.ArgumentParser(description="Dal tokens.json al CSS, a Swift e al front matter del DESIGN.md.")
    a.add_argument("token")
    a.add_argument("--css"); a.add_argument("--swift"); a.add_argument("--design")
    a.add_argument("--controlla", action="store_true", help="non scrive: esce con 1 se un file non viene dai token")
    a.add_argument("--rem", type=float, default=16, help="px di 1rem, la font-size di :root (predefinito 16)")
    x = a.parse_args()
    global REM
    REM = x.rem
    if x.swift: print(f"1rem = {REM:g}px", file=sys.stderr)
    try:
        with open(x.token, encoding="utf-8") as f: j = json.load(f)
        if not isinstance(j, dict): raise ValueError("il file non è un oggetto di token")
    except (OSError, ValueError) as e: sys.exit(f"Token non leggibili: {e}")
    uscite = []
    if x.css: uscite.append((x.css, lambda vecchio: css(j)))
    if x.swift: uscite.append((x.swift, lambda vecchio: swift(j)))
    avvisi = []
    if x.design: uscite.append((x.design, lambda vecchio: design(vecchio, front_matter(j), avvisi)))
    if not uscite: sys.stdout.write(css(j)); return
    diversi = []
    for nome, fa in uscite:
        try:
            with open(nome, encoding="utf-8") as f: vecchio = f.read()
        except FileNotFoundError: vecchio = ""
        nuovo = fa(vecchio)
        if x.controlla:
            if nuovo != vecchio: diversi.append(nome)
        elif nuovo != vecchio:
            with open(nome, "w", encoding="utf-8") as f: f.write(nuovo)
            print(f"Scritto: {nome}", file=sys.stderr)
    if avvisi: print("Nel DESIGN.md restano voci che i token non hanno: " + ", ".join(avvisi), file=sys.stderr)
    if diversi: sys.exit("Non vengono dai token (rifalli con genera.py): " + ", ".join(diversi))


if __name__ == "__main__":
    main()
