#!/usr/bin/env bash
# Decide qué trabajos de la CI hacen falta (ADR 0024). Escribe en $GITHUB_OUTPUT:
#   seguir: lint, tipos, tests y build (siempre en los PR).
#   bd:     migraciones, RLS (pgTAP) y tipos de BD, si cambia algo de la base de datos.
#   e2e:    Playwright y axe, si cambia algo más que documentación.
# Ante cualquier duda (evento desconocido, git falla), lo ejecuta todo.
set -euo pipefail

EVENTO="${1:-}"
SALIDA="${GITHUB_OUTPUT:-/dev/stdout}"

todo() {
  printf 'seguir=%s\nbd=%s\ne2e=%s\n' "$1" "$1" "$1" >> "$SALIDA"
  exit 0
}

# Archivos que afectan a la base de datos local y a sus tipos generados.
BD='^(supabase/|packages/db/|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|\.nvmrc$|\.github/workflows/ci\.yml$|\.github/scripts/ci-cambios\.sh$)'
# Archivos que no cambian lo que prueban los e2e: documentación, pgTAP y otros workflows.
SIN_E2E='^(docs/|\.claude/|supabase/tests/|LICENSE$|\.github/dependabot\.yml$|\.github/workflows/(supabase-staging|rama-prueba|demo-diaria)\.yml$)|\.md$'

case "$EVENTO" in
  schedule)
    # Ejecución nocturna en main: solo si hubo alguna fusión en las últimas 26 horas
    # (24 más un margen por si GitHub retrasa el programado).
    ULTIMO=$(git log -1 --format=%ct HEAD 2>/dev/null) || todo true
    if [ $(( $(date +%s) - ULTIMO )) -lt $(( 26 * 3600 )) ]; then
      todo true
    fi
    echo "::notice::main no ha cambiado en las últimas 26 horas: no se repite la CI."
    todo false
    ;;
  pull_request)
    # HEAD es el merge del PR con main; HEAD^1, main.
    ARCHIVOS=$(git diff --name-only HEAD^1 HEAD 2>/dev/null) || todo true
    BD_CAMBIA=false
    E2E_CAMBIA=false
    # Sin grep -q en tuberías: con pipefail, su salida anticipada puede dar un falso "no".
    if [ -n "$(printf '%s\n' "$ARCHIVOS" | grep -E "$BD" || true)" ]; then BD_CAMBIA=true; fi
    if [ -n "$(printf '%s\n' "$ARCHIVOS" | grep -Ev "$SIN_E2E" || true)" ]; then E2E_CAMBIA=true; fi
    printf 'seguir=true\nbd=%s\ne2e=%s\n' "$BD_CAMBIA" "$E2E_CAMBIA" >> "$SALIDA"
    echo "Base de datos: $BD_CAMBIA. e2e: $E2E_CAMBIA."
    ;;
  *)
    todo true
    ;;
esac
