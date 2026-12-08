# 0043 · Objetivos táctiles, cifras y formato de números

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RNF-62, RNF-60, RF-50, RF-51

## Contexto
Al revisar la web de pruebas había enlaces de 17 a 30 px de alto, horas en la fuente de texto (cero tachado), decimales con punto en castellano y una barra de desplazamiento gris bajo los filtros por población.

## Decisiones
1. **44 px útiles.** Los enlaces que van solos en su línea usan la clase `.link-block` (y `.salon-name`, `.service-meta a`): `min-block-size: var(--min-target)` sin agrandar la letra. Excepción documentada: un enlace dentro de una frase. Las casillas se miden por su etiqueta. `e2e/objetivos-tactiles.spec.ts` recorre las pantallas principales a 375 px y falla con la lista de lo que se queda corto. También se estilan los campos de contraseña, hora y url, que estaban sin estilo.
2. **Cifras.** Las horas y los teléfonos dentro de una frase o un botón van en `.numeric-inline` (Barlow Condensed, cifras tabulares). Los mensajes llevan la etiqueta `<hour>` o `<num>` y se pintan con `t.rich`. `.numeric` también pasa a cifras tabulares.
3. **Cero normal.** Atkinson Hyperlegible Next, tal como la servimos, no trae un cero normal (comprobado en la tabla GSUB: solo `ccmp`, `frac`, `locl`, `pnum` y `tnum`; el cero lleva la barra dibujada). No hay ajuste de `font-feature-settings` que lo consiga. Decisión de Jordi: los teléfonos van en Barlow (cero normal) y las direcciones mantienen Atkinson con el cero tachado.
4. **Números.** `formatNumber` en `packages/i18n/src/numbers.ts` (Intl.NumberFormat con el idioma de la interfaz, cifras 0-9). Los textos reciben el número ya escrito (`{value} h`, `{value} %`). Los teléfonos salen con `formatPhone` (600 12 34 56) y siguen en E.164 en la base de datos.
5. **Sin barra de desplazamiento** en los filtros por población (`scrollbar-width: none`): el último filtro queda cortado y así se ve que hay más; sin sombras ni degradados.
