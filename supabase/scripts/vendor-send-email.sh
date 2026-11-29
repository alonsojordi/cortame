#!/usr/bin/env bash
# Prepara la función send-email para desplegarla: copia dentro de su carpeta el código que
# importa de packages/ y reescribe deno.json para apuntar a esas copias. Así el paquete que
# se sube a Supabase solo contiene archivos de supabase/functions, que es lo que documenta
# Supabase para los archivos incluidos (https://supabase.com/docs/guides/local-development/cli/config).
# Uso: supabase/scripts/vendor-send-email.sh <carpeta de la función>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
FN="$1"
VENDOR="$FN/_vendor"
rm -rf "$VENDOR"
mkdir -p "$VENDOR/i18n"
cp -r "$ROOT/packages/email/src" "$VENDOR/email"
cp -r "$ROOT/packages/tokens/src" "$VENDOR/tokens"
cp "$ROOT/packages/i18n/src/locales.ts" "$VENDOR/i18n/locales.ts"
cp -r "$ROOT/packages/i18n/messages" "$VENDOR/i18n/messages"
find "$VENDOR" -name '*.test.ts' -delete
cat > "$FN/deno.json" <<'JSON'
{
  "imports": {
    "@cortame/email": "./_vendor/email/index.ts",
    "@cortame/i18n/locales": "./_vendor/i18n/locales.ts",
    "@cortame/i18n/messages/es": "./_vendor/i18n/messages/es.json",
    "@cortame/i18n/messages/ca": "./_vendor/i18n/messages/ca.json",
    "@cortame/i18n/messages/en": "./_vendor/i18n/messages/en.json",
    "@cortame/i18n/messages/de": "./_vendor/i18n/messages/de.json",
    "@cortame/i18n/messages/ar": "./_vendor/i18n/messages/ar.json",
    "@cortame/tokens": "./_vendor/tokens/index.ts"
  }
}
JSON
