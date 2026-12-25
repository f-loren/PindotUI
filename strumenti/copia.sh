#!/bin/bash
# PindotUI, © 2026 f-loren, AGPL-3.0-only (../LICENSE).
# Copia pindot/ in <cartella>/pindot, senza pestare una copia ritoccata a mano.
# Deve girare con la bash 3.2 del Mac e su Linux.
set -euo pipefail
export LC_ALL=C
unset CDPATH

errore() { printf '%s\n' "$@" >&2; exit 1; }

# tutto ciò che non è una cartella, con percorsi relativi e in ordine stabile; .DS_Store e ._* li crea il Mac (i secondi sui dischi exFAT)
elenco() { (cd -- "$1" && find . ! -type d ! -name .DS_Store ! -name '._*' ! -path ./IMPRONTE | sed 's|^\./||' | sort); }
sha256() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 -- "$1"
  else sha256sum -- "$1"; fi
}
impronte() { elenco "$1" | while IFS= read -r f; do (cd -- "$1" && sha256 "$f") || exit 1; done; }

[ $# -eq 1 ] && [ -d "$1" ] || errore "Uso: strumenti/copia.sh <cartella dell'app>" \
  "La cartella deve esistere: la libreria viene copiata in <cartella>/pindot."

origine="$(cd -- "$(dirname -- "$0")/../pindot" && pwd -P)"
app="$(cd -- "$1" && pwd -P)"
meta="$app/pindot"

[ ! -L "$meta" ] || errore "$meta è un collegamento simbolico: non scrivo nulla."
# -ef e non il confronto dei nomi: sul Mac maiuscole e minuscole sono la stessa cartella
d="$app"
while :; do
  if [ "$d" -ef "$origine" ] || [ "$meta" -ef "$origine" ]; then
    errore "La destinazione è la libreria stessa, o sta dentro: non scrivo nulla."
  fi
  [ "$d" != / ] || break
  d="$(dirname -- "$d")"
done

prima=""
if [ -e "$meta" ]; then
  [ -d "$meta" ] || errore "$meta c'è già e non è una cartella: non scrivo nulla."
  [ -f "$meta/IMPRONTE" ] || errore "$meta c'è già ma manca IMPRONTE: non so se è stata toccata, non scrivo nulla." \
    "File presenti:" "$(elenco "$meta")"
  collegamenti="$(cd -- "$meta" && find . -type l | sed 's|^\./|collegamento: |')"
  [ -z "$collegamenti" ] || errore "La copia in $meta è stata toccata: non scrivo nulla." "$collegamenti"
  adesso="$(impronte "$meta")"
  # una riga di shasum: 64 caratteri di impronta, due spazi, il percorso
  diversi="$(printf '%s\n' "$adesso" | awk '
    !length($0) { next }
    { nome = substr($0, 67); somma = substr($0, 1, 64) }
    FILENAME == ARGV[1] { vecchia[nome] = somma; next }
    !(nome in vecchia) { print "aggiunto: " nome; next }
    { if (vecchia[nome] != somma) print "cambiato: " nome; delete vecchia[nome] }
    END { for (nome in vecchia) print "tolto: " nome }
  ' "$meta/IMPRONTE" -)"
  [ -z "$diversi" ] || errore "La copia in $meta è stata toccata: non scrivo nulla." "$diversi" \
    "Le modifiche vanno portate nella libreria o in un foglio dell'app, poi si rimette la copia com'era."
  prima="$(head -n 1 "$meta/VERSIONE")"
fi

# Si prepara accanto e poi si scambia: se qualcosa si ferma, la vecchia resta o torna.
# shortcut: con kill -9 o corrente che salta fra i due mv la vecchia resta in .pindot-*/vecchia, da rimettere a mano.
prov="$(mktemp -d "$app/.pindot-nuova.XXXXXX")"
pulisci() {
  if [ -d "$prov/vecchia" ] && [ ! -e "$meta" ]; then
    mv -- "$prov/vecchia" "$meta" || { echo "La copia di prima è in $prov/vecchia" >&2; return; }
  fi
  rm -rf -- "$prov"
}
trap pulisci EXIT
trap 'exit 1' HUP INT TERM

# nuova/ e non $prov: mktemp crea cartelle che legge solo chi le ha fatte
cp -R "$origine" "$prov/nuova"
find "$prov/nuova" \( -name .DS_Store -o -name '._*' \) -exec rm -f {} +
impronte "$prov/nuova" > "$prov/nuova/IMPRONTE"
versione="$(head -n 1 "$prov/nuova/VERSIONE")"

[ ! -e "$meta" ] || mv -- "$meta" "$prov/vecchia"
mv -- "$prov/nuova" "$meta"

echo "Copiata la versione $versione in $meta"
if [ -n "$prima" ]; then
  echo "Prima c'era la versione $prima"
  [ "$prima" = "$versione" ] || echo "Leggi le novità in $meta/VERSIONE"
fi
