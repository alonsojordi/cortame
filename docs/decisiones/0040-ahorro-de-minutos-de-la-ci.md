# ADR 0040 · Ahorro de minutos de la CI

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0003 (GitHub Flow), ADR 0010 (rama prueba), ADR 0014 (consumo)

## Contexto
El repositorio es privado y la cuenta usa GitHub Free. Su uso incluido de Actions es de 12 USD al mes, que con ejecutores Linux de 2 núcleos (0,006 USD por minuto) son unos 2.000 minutos. Se reinicia al empezar cada mes, a las 00:00 UTC del día 1. Sin forma de pago, el uso se bloquea al gastarlo ([GitHub Docs, «GitHub Actions billing»](https://docs.github.com/en/billing/concepts/product-billing/github-actions)).

El 1 de diciembre se midieron unos 525 minutos en un solo día:
- e2e en los PR: 229 (27 ejecuciones de 8 a 11 minutos).
- La CI completa repetida en `main` tras cada fusión: 103 (8 fusiones).
- Lint, tipos y tests en los PR: 64. pgTAP en los PR: 60.
- `supabase-staging`: 61. `rama-prueba`: 8.

## Decisión
En `ci.yml`:
1. **Primero lint, tipos y tests.** pgTAP y e2e esperan a que pasen. Si fallan, no se gastan los 10 minutos de e2e en un PR que de todas formas hay que arreglar. A cambio, el resultado completo tarda unos 2 minutos más.
2. **Solo lo que el PR toca** (`.github/scripts/ci-cambios.sh`). Lint, tipos, tests y la build corren siempre, también en un PR de documentación (comprueban el formato del Markdown). pgTAP corre si cambia `supabase/`, `packages/db/`, las dependencias o la propia CI. e2e corre si cambia algo más que documentación, `.claude/`, los tests pgTAP o los otros workflows. Ante cualquier duda, lo ejecuta todo.
3. **PR apilados: solo lo rápido** (añadido el 2026-12-02). Un PR cuya base no es `main` (depende de otro PR sin fusionar) pasa lint, tipos, tests y build, pero no pgTAP ni e2e: aún no puede fusionarse en `main`, y cada push suyo gastaría unos 10 minutos de e2e que se repetirán igual al final. Cuando se fusiona el PR anterior y se borra su rama, GitHub cambia la base del PR a `main` y lanza el evento `edited` (con `changes.base`) ([GitHub Docs, «Events that trigger workflows», `pull_request`](https://docs.github.com/actions/using-workflows/events-that-trigger-workflows#pull_request)). El workflow `ci-cambio-de-base.yml` lo detecta y llama a `ci.yml`, que ya sí lo ejecuta todo. Regla: **antes de fusionar un PR en `main`, comprobar que ve pgTAP y e2e ejecutados** (no «skipped») en el último commit. `ci-cambios.test.sh` prueba la lógica y corre en la CI.
4. **`main` no repite la CI tras cada fusión.** Cada PR ya pasó la CI completa contra `main`. Para detectar choques entre PR fusionados seguidos, la CI completa corre en `main` una vez cada noche (02:41 UTC), solo si hubo alguna fusión en las últimas 26 horas. También se puede lanzar a mano (Actions → ci → Run workflow).
5. Se mantienen `concurrency` con `cancel-in-progress` por rama, la caché de pnpm y `timeout-minutes` en cada trabajo.

En `dependabot.yml`: comprobación mensual en lugar de semanal, y las actualizaciones agrupadas en un PR por ecosistema. Las actualizaciones de seguridad no dependen de este calendario ([GitHub Docs, «Dependabot options reference»](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference)).

`supabase-staging.yml` y `rama-prueba.yml` siguen igual: en `main` son el despliegue, no una comprobación.

## Alternativas descartadas
- Dividir e2e en varios trabajos en paralelo (shards): termina antes, pero se factura cada trabajo, así que gasta lo mismo o más.
- Playwright con 2 procesos en la CI (el ejecutor de un repositorio privado tiene 2 núcleos y Playwright usa la mitad): se probó en el PR y los e2e pasaron de unos 8 minutos a 7,5, dentro de la variación normal, y apareció un fallo intermitente. No compensa.
- Guardar en caché los navegadores de Playwright: la descarga tarda unos 28 s, y casi todo es la instalación de dependencias del sistema, que igualmente hay que hacer. Ahorra muy poco y añade pasos.
- `paths-ignore` en el workflow: salta también lint y formato en los PR de documentación.
- e2e solo en PR que no son borrador: ahorraría mucho, pero cambia la forma de trabajar de todos los hilos. Queda como opción si no basta.
- Escuchar `edited` en el propio `ci.yml`: se dispara también al editar título o descripción, y una ejecución saltada con el mismo nombre de comprobación podría tapar un fallo. Por eso va en un workflow aparte.

## Consecuencias
- Estimación con los datos del 1 de diciembre: de unos 525 a unos 400 minutos al día de trabajo intenso (unos 90 menos en `main` y entre 20 y 40 menos por saltar pgTAP y por no lanzar e2e cuando fallan lint, tipos o tests). No basta para un mes entero a ese ritmo: lo que más gasta es el número de pushes a los PR.
- Un choque entre dos PR fusionados el mismo día se detecta por la noche, no al momento. Mientras tanto, `rama-prueba` ya habrá copiado `main` a la rama de pruebas.
- Si un PR solo cambia documentación, sus comprobaciones de pgTAP y e2e aparecen como saltadas (skipped), no como fallidas.
- Opciones si sigue sin bastar: hacer público el repositorio (los ejecutores estándar son gratis en repositorios públicos) o usar un ejecutor propio (self-hosted, gratis). Ver docs/06.

## Limitaciones que aceptamos
- **Un PR apilado puede mostrar verde sin haber pasado pgTAP ni e2e.** Es correcto mientras su base no sea `main`, pero no basta para fusionar. Si por cualquier motivo se retargetea sin que corra la CI entera, se lanza a mano (Actions → ci → Run workflow, sobre la rama del PR) o con un push nuevo.
- **`main` solo se comprueba por la noche.** Si dos PR que pasaron la CI por separado chocan al fusionarlos, no se detecta hasta la CI nocturna. Mientras tanto, `rama-prueba` ya habrá copiado ese `main` a la web de pruebas con amigos. Si hace falta antes, se lanza a mano: Actions → ci → Run workflow.
- **Las pruebas se eligen según los archivos cambiados.** Un PR sin cambios en la base de datos no pasa pgTAP. Un PR solo de documentación no pasa los e2e. Si un archivo afecta a algo y no está en la lista de `ci-cambios.sh` (por ejemplo, un archivo de configuración nuevo en la raíz que cambie la base de datos), esas pruebas no correrán. Al crear carpetas o archivos de configuración nuevos, hay que revisar esa lista.
- **Si fallan lint, tipos o tests, no hay resultado de e2e** en esa ejecución. Hay que arreglar lo primero para saber si los e2e pasan.
- **El resultado completo tarda unos 2 minutos más**, porque pgTAP y e2e esperan a lint, tipos y tests.
- **Dependabot propone actualizaciones una vez al mes**, no cada semana. Las de seguridad siguen llegando cuando se publican.
- **Los programados de GitHub pueden retrasarse** en horas de mucha carga, y alguno puede no ejecutarse ([GitHub Docs, «Events that trigger workflows»](https://docs.github.com/actions/using-workflows/events-that-trigger-workflows#schedule)).

## Si algún día el repositorio se hace público
Los ejecutores estándar son gratis en los repositorios públicos ([GitHub Docs, «GitHub Actions billing»](https://docs.github.com/en/billing/concepts/product-billing/github-actions)), así que los recortes de este ADR dejan de hacer falta. Antes de cambiar la visibilidad:

1. **Revisar el historial completo**, no solo el último commit: todo lo subido alguna vez se podrá ver. Buscar claves, contraseñas, tokens, correos personales y datos reales de personas. Si aparece algo, cambiar ese secreto (rotarlo) antes de publicar: borrarlo del historial no basta, porque puede haber copias.
2. **Activar el escaneo de secretos y la protección al hacer push** (Settings → Code security). En los repositorios públicos son gratis.
3. **Proteger `main`** con una regla (ruleset): solo por PR, con la CI en verde y una revisión. En un repositorio público del plan Free sí está disponible. Marcar como obligatorias las tres comprobaciones de `ci.yml`.
4. **Volver a la CI completa en cada PR y en `main`:** recuperar el `push` a `main` en `ci.yml`, quitar el programado nocturno y decidir si se mantiene `ci-cambios.sh`. Con comprobaciones obligatorias, un trabajo que se salta por una condición cuenta como correcto y no impide fusionar ([GitHub Docs, «Troubleshooting required status checks»](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/troubleshooting-required-status-checks)).
5. **PR desde forks:** en Settings → Actions → General, elegir «Require approval for all outside collaborators», para que nadie de fuera ejecute workflows sin tu aprobación. No usar nunca `pull_request_target` con código del PR. Los workflows ya tienen `permissions` mínimos, y `supabase-staging.yml` ya no se ejecuta en PR de forks, que no reciben los secretos.
6. **Vercel:** comprobar que los PR desde forks no despliegan previews con las variables de staging sin autorización (protección de forks de Git en Vercel).
7. **Elegir una licencia** (o dejar claro que no se concede ninguna). Sin licencia, se puede ver el código, pero no reutilizarlo.
8. **Volver a Dependabot semanal** si se quiere.
9. **Programados:** en un repositorio público, GitHub desactiva los workflows programados tras 60 días sin actividad (`ci` nocturno y `demo-diaria`).
10. Actualizar este ADR (estado «sustituida») y `docs/06`.
