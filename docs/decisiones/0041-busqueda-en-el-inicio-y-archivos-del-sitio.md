# 0041 · Búsqueda en el inicio, rutas sueltas y archivos del sitio

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RNF-21, RNF-83 (CSP y CI), RF-3D (buscador)

## Contexto
Al revisar la web de pruebas había errores de consola por la CSP, 404 en `/favicon.ico`, `/robots.txt`
y `/sitemap.xml`, y dos precargas de la portada (`?ciudad=…&_rsc=…`) que devolvían 404.

## Decisiones
1. **Precargas con 404.** `proxy.ts` excluía las precargas (`next-router-prefetch`) del proxy, siguiendo la
   guía de CSP de Next.js. Pero next-intl necesita el proxy para reescribir `/` a `/es` (castellano sin
   prefijo, ADR 0011): sin él, la precarga de `/` no encontraba página y daba 404, y su cuerpo (la 404 de
   Next.js, con estilos en línea sin nonce) producía los errores de CSP en las páginas que enlazaban a ellas.
   Ahora el proxy se ejecuta en todas las peticiones de página. No se afloja la CSP.
2. **Búsqueda en el inicio.** El inicio ya tenía el campo de búsqueda, pero enviaba a `/buscar`. Ahora los
   resultados salen en el propio inicio (`/?q=…`), y `/buscar` redirige con 308 a `/` conservando `?q=` y el
   idioma. Menos pantallas, menos que mantener (`docs/01-producto.md` §3).
3. **`/ayuda`** solo existe como `/ayuda/enlace-google` (lo enlaza la pantalla de compartir). `/ayuda` a
   secas redirige con 308 a `/`.
4. **Archivos del sitio.** `favicon.ico` (generado a partir del icono 12:15 sobre el color de acento; se
   cambiará cuando Jordi elija el logo), `robots.txt` (bloquea `/panel`, `/admin`, `/cita`, `/auth`,
   `/entrar`, `/baja` y `/mis-citas`, con y sin prefijo de idioma; en el modo prueba bloquea todo) y
   `sitemap.xml` (la portada, el listado y solo los salones con `listed = true`; vacío en el modo prueba).
   robots.txt no es un control de acceso: la protección real es la sesión y las RLS.
5. **CSP en los e2e.** `e2e/csp-consola.spec.ts` falla si la consola de la portada, el listado, el salón, la
   reserva, la cita o el panel muestra un error de CSP. Los avisos que citan `vercel.live` (la barra de
   comentarios de Vercel, que solo existe en las previews) se descartan por el origen; no son de la app.

## Pendiente
La página 404 de Next.js sigue sin nonce: se arregla al crear la 404 propia (bloque 2 de la ronda de
estética y errores técnicos).
