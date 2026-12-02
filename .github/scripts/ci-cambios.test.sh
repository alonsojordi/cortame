#!/usr/bin/env bash
# Pruebas de ci-cambios.sh con repositorios git temporales. Se ejecuta en la CI y a mano:
#   .github/scripts/ci-cambios.test.sh
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/ci-cambios.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FALLOS=0

# Crea un repo con un commit de main y otro (HEAD) que cambia $1, como el merge de un PR.
repo() {
  rm -rf "$TMP/r" && mkdir -p "$TMP/r" && cd "$TMP/r"
  git init -q && git config user.email t@t && git config user.name t
  mkdir -p supabase apps
  echo a > apps/a.ts && git add . && git commit -qm base
  mkdir -p "$(dirname "$1")" && echo b > "$1" && git add . && git commit -qm pr
}

# comprobar <nombre> <esperado "bd=.. e2e=.."> <archivo> <BASE_REF> <DEFAULT_BRANCH>
comprobar() {
  repo "$3"
  OUT="$TMP/out"
  : > "$OUT"
  BASE_REF="$4" DEFAULT_BRANCH="$5" GITHUB_OUTPUT="$OUT" "$SCRIPT" pull_request > /dev/null
  OBTENIDO="$(grep -E '^(bd|e2e)=' "$OUT" | tr '\n' ' ' | sed 's/ $//')"
  if [ "$OBTENIDO" != "$2" ]; then
    echo "FALLO $1: esperado '$2', obtenido '$OBTENIDO'"
    FALLOS=$((FALLOS + 1))
  else
    echo "ok: $1"
  fi
}

comprobar "PR a main con BD y web" "bd=true e2e=true" supabase/migrations/x.sql main main
comprobar "PR a main solo web" "bd=false e2e=true" apps/b.ts main main
comprobar "PR a main solo docs" "bd=false e2e=false" docs/x.md main main
comprobar "PR apilado con BD y web: solo lo rápido" "bd=false e2e=false" supabase/migrations/x.sql feat/otra main
comprobar "PR apilado solo web: solo lo rápido" "bd=false e2e=false" apps/b.ts feat/otra main
comprobar "base desconocida: todo" "bd=true e2e=true" supabase/migrations/x.sql "" ""

exit "$FALLOS"
