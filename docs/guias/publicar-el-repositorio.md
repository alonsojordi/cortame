# Guía: hacer público el repositorio

Estado: preparada el 2026-12-06 (hilo «Preparar el repositorio para hacerlo público»). Complementa el ADR 0024.

## Por qué

En un repositorio público, los ejecutores estándar de GitHub Actions son gratis y no gastan los minutos incluidos ([GitHub Docs, «GitHub Actions billing»](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Además, los rulesets (protección de `main`) están disponibles en repositorios públicos con GitHub Free ([GitHub Docs, «About rulesets»](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)).

## Auditoría del historial (2026-12-06)

Se revisaron los 111 commits de todas las ramas con gitleaks 8.28.0 y búsquedas a mano (correos, teléfonos, JWT, contraseñas, archivos `.env`/claves):

- **Sin secretos reales.** Los 7 avisos de gitleaks son datos de pega de los tests (claves VAPID de pega para los e2e, claves de ejemplo). Ya lo dicen los comentarios del código.
- **Autores de los commits:** solo correos `noreply` de GitHub, de Claude y de bots. Ningún correo personal.
- **Correos y teléfonos:** solo de ejemplo (`example.com`, `test.local`, `+34 600 000 000`).
- **Visibles al publicar, sin ser secretos:** el identificador del proyecto Supabase de staging (`hzjdostogfriunhdtcez`), el nombre de usuario de Vercel en los patrones de redirección y la cuenta de prueba `test`/`test` (solo staging, datos ficticios, ADR 0017).

Los secretos de verdad (claves de Supabase, VAPID, Resend, tokens) están solo en GitHub Secrets y Vercel, nunca en el repositorio.

## Pasos para publicarlo (los hace Jordi)

1. Fusionar el PR de preparación (con tu OK).
2. Decidir la licencia (ver el PR) y, si eliges una, añadir el archivo `LICENSE`.
3. Settings → General → Danger Zone → Change visibility → Make public.
4. Settings → Actions → General → «Fork pull request workflows from outside collaborators» → **Require approval for all outside collaborators**.
5. Settings → Code security: activar **Secret scanning**, **Push protection** y **Private vulnerability reporting**.
6. Settings → Rules → Rulesets → New branch ruleset sobre `main`: requerir PR, comprobaciones de `ci.yml` y bloquear force push.
7. Reactivar los workflows: Actions → cada workflow → «...» → Enable workflow (o `gh workflow enable`).
8. En Vercel: Settings → Git → comprobar la protección de despliegues desde forks.
9. Opcional: Settings → Emails → «Keep my email addresses private» y «Block command line pushes that expose my email», para que tus futuros commits sigan usando el correo noreply.
