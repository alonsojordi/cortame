# 0057 · Firefox y WebKit semanales y presupuesto de JavaScript

Estado: aceptada · Fecha: 2026-12-30 · Requisitos: RNF-82, RNF-71, RNF-83

## Contexto
Los e2e solo corrían en Chromium (móvil y escritorio) y no había ninguna medida del JavaScript de la página pública, aunque RNF-82 pide Chrome, Safari y Firefox y RNF-71 un objetivo de 100 KB comprimidos. Al ser público el repositorio, los minutos de CI ya no son el límite (ADR 0040), pero cada navegador extra multiplica el tiempo de cada PR.

## Decisiones
1. **Firefox (escritorio) y WebKit (iPhone 15) solo para el flujo de reserva y gestión de la cita** (`reserva`, `gestion`, `confirmar-asistencia`, `ver-mas-dias`), con el workflow `navegadores.yml`: cada lunes y a mano. Los proyectos de Playwright solo existen con `E2E_NAVEGADORES=todos`, así que `pnpm e2e` y la CI de cada PR no cambian.
2. **Presupuesto de JS** (`e2e/presupuesto-js.spec.ts`): suma el JS comprimido (gzip) de `/s/<salón>` y falla por encima de 250 KB. El objetivo sigue siendo 100 KB (RNF-71); el tope se baja cuando haya una medida real en la CI (la cifra sale en el registro del test).
3. Sin dependencias nuevas (no se usa Lighthouse CI).

## Pendiente
- Medir con un móvil de gama media y 4G real (LCP, INP, CLS; RNF-70): requiere herramienta externa o dispositivo.
- Hacer obligatorio `navegadores` cuando lleve unas semanas en verde.
