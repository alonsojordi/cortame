# ADR 0003 · Flujo de trabajo: GitHub Flow

Fecha: 2026-11-28 · Estado: aceptada

## Contexto
El equipo es una persona más Claude. Hace falta un flujo sencillo que mantenga `main` siempre desplegable y que cumpla RNF-31 (rama principal protegida, PR obligatorio, CI en verde) y RNF-86 (commits convencionales y changelog).

## Decisión
Se usa **GitHub Flow**, según la guía oficial (https://docs.github.com/get-started/using-github/github-flow):

1. Cada tarea sale de `main` en una rama corta y descriptiva.
2. Se trabaja en esa rama con commits pequeños y se sube con push.
3. Se abre un pull request contra `main`.
4. Los comentarios de la revisión se atienden con nuevos commits en la misma rama.
5. Se fusiona con **squash merge** cuando la CI está en verde y Jordi ha aprobado.
6. Después se borra la rama.

**Reglas**
- `main` está protegida: solo cambia mediante un PR, con la CI en verde y la revisión de Jordi. No se permiten push directos, force push ni borrados.
- Nombres de rama: `feat/<rf-id>-descripcion`, `fix/...`, `chore/...` y `docs/...`. Las ramas que crea Claude en sus sesiones empiezan por `claude/`.
- Commits y títulos de PR en formato Conventional Commits y en castellano (`feat: añade asistente de alta`). Con squash merge, el título del PR es el commit que queda en `main`.
- Las versiones se marcan con etiquetas `vX.Y.Z` (SemVer) sobre `main`, con su release en GitHub.

## Consecuencias
- El historial de `main` es lineal, con un commit por PR, y permite generar el changelog a partir de los títulos.
- La protección de `main` se configura en GitHub con un *ruleset* (Settings → Rules → Rulesets). En repositorios privados, los rulesets requieren GitHub Pro, Team o Enterprise Cloud; con GitHub Free solo funcionan en repositorios públicos (documentación oficial "About rulesets").
