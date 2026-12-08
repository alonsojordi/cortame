# 0042 · Página 404 y pantalla de error

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RF-50, RNF-21, RNF-41, RNF-60

## Contexto
La 404 era la de Next.js: en inglés, sin estilos y con scripts y estilos en línea sin nonce (errores de CSP). No había pantalla de error propia: un fallo mostraba la genérica de Next.js.

## Decisiones
1. **404 por idioma.** `app/[locale]/[...rest]/page.tsx` captura cualquier dirección inexistente y llama a `notFound()`; se pinta `app/[locale]/not-found.tsx` dentro del diseño normal (cabecera de la marca, menú y pie), en el idioma de la ruta. Sin prefijo es castellano (ADR 0011).
2. **404 sin idioma.** `app/not-found.tsx` cubre lo que el proxy no atiende (`/api/…`, archivos): idioma de `Accept-Language` (`i18n/pick-locale.ts`) y, si no hay, castellano. Va dinámica para recibir el nonce de la CSP.
3. **Contenido.** Un título que dice qué pasó, una frase que dice qué hacer y un solo botón principal, «Ver peluquerías» (44 px). Sin ilustraciones ni animaciones.
4. **Pantalla de error.** `app/[locale]/error.tsx`, con el mismo estilo: título, frase, «Probar de nuevo» y «Ver peluquerías». No muestra el mensaje del error ni su identificador, que pueden llevar datos técnicos o personales (RNF-41).

## Pendiente
`global-error.tsx` (fallo del propio diseño raíz) no se ha creado: necesitaría textos sin el sistema de idiomas.
