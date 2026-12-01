# ADR 0020 · QR, cartel imprimible e identidad de la página del salón

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0009, 0013, 0018 · Requisitos: RF-30, RF-3A, RF-3C, RF-33, RNF de privacidad (RGPD art. 5.1.c y 25) y de accesibilidad (WCAG 2.2 AA)

## Contexto
Sin marketplace, el enlace y el QR son la forma de conseguir reservas. Hasta ahora el salón tenía su página en `/s/<slug>`, pero no podía imprimir un QR, ni poner su logotipo o una foto, ni su Instagram, ni su política de cancelación. Y la web no carga nada de terceros en el navegador (CSP `img-src 'self'`).

## Decisión
**QR.** Se genera en el servidor, como SVG, con `qrcode-generator` (MIT, sin dependencias, 1 archivo, con tipos). Hacerlo a mano exige implementar Reed-Solomon y las máscaras de la norma ISO/IEC 18004, y un fallo ahí daría un QR que no se lee; la librería es pequeña y está probada. Los tests lo decodifican de verdad (con `jsqr`, solo en tests). Corrección de errores M, zona de silencio de 4 módulos.

**Cartel en PDF (A4 y A5).** Se genera en el servidor con `pdf-lib` y `@pdf-lib/fontkit` (MIT; sin binarios ni servicios): el QR va como rectángulos vectoriales y la hora es el motivo visual del ADR 0018 (libre con borde, ocupada discontinua y tachada, elegida rellena), distinguidas por la forma además del color (WCAG 1.4.1). Usa los colores de `packages/tokens` y las mismas tipografías (Barlow Condensed y Atkinson Hyperlegible Next). `fontkit` no sabe recortar fuentes `.woff2` (falla al incrustarlas), así que `apps/web/server/share/fonts/` tiene las dos fuentes en `.ttf`, convertidas con `fonttools` desde los archivos de `public/fonts` (licencia OFL, la misma). Atkinson, que es variable, se fija en peso 400. Solo el subconjunto latino: lo que no tiene se imprime sin tilde o como «?». El cartel sale en es, ca, en o de; en árabe sale en castellano.

**Enlace por canal.** La sección «Compartir» da el enlace general y uno por canal (`?o=instagram`, `?o=google`, `?o=whatsapp`). El QR del cartel lleva `?o=cartel`. El cartel escribe la dirección sin parámetros. La ayuda `/ayuda/enlace-google` explica los pasos y se comprobó el 1 de diciembre de 2026 con la ayuda oficial de Google (Perfil de Empresa): «Editar perfil» → «Contacto» → «Sitio web», y «Reserva» → «Añadir enlace». Google exige el perfil verificado, un enlace por dominio, nada de redes sociales ni acortadores, y que la página cargue sin captcha ni inicio de sesión. Los pasos de Instagram **no** están comprobados con su ayuda oficial y la página lo dice.

**Identidad.** `salons` gana `instagram`, `cancellation_policy`, `logo_path/alt` y `cover_path/alt`. El texto alternativo es obligatorio (restricción en la base de datos), y la ruta de la imagen tiene que estar en la carpeta del propio salón.
- **Imágenes en un bucket privado** `salon-media` (solo `image/webp`, 2 MB). Políticas sobre `storage.objects`: los miembros del salón leen su carpeta; solo el owner con MFA escribe, cambia o borra, y solo en la carpeta de su salón (`app.media_salon(name)`).
- **Se sirven desde nuestro dominio** (`/api/salon-media/<slug>/<logo|cover>?v=…`), no con enlaces firmados de Supabase: así `img-src 'self'` no cambia y no se carga nada de terceros. Son públicas, como la propia página del salón.
- **Validación en servidor** con `sharp` (la misma librería que usa Next.js para sus imágenes): máximo 4 MB, tipo real por los primeros bytes (JPEG, PNG o WebP; un SVG o un `.png` falso se rechazan), límite de 40 millones de píxeles, giro según EXIF, redimensionado (logotipo hasta 512 px; portada 1600×800) y recodificado a WebP. Al recodificar se pierden los metadatos EXIF (ubicación GPS, cámara, fecha). El nombre del archivo no lo elige quien sube: `<salón>/<tipo>-<16 hex>.webp`.
- **Mapa sin incrustar:** la dirección enlaza a Google Maps (`api=1`, URL oficial de búsqueda), que solo se abre si la persona pulsa. Instagram, igual.
- **Política de cancelación (RF-3C):** el texto del salón (hasta 500 caracteres) y siempre la regla real del sistema (`MANAGE_NOTICE_MINUTES`). Se ve en la portada del salón y otra vez en el paso de los datos, antes de confirmar.

**Origen de las visitas (RF-3A).** `?o=` se traduce a una lista cerrada de siete valores; cualquier otro cuenta como «otros», así que nunca se guarda texto libre. `public.record_salon_visit` (solo `service_role`) suma 1 al contador del día (en la zona del salón) y origen. Sin cookies, IP, agente de usuario ni identificador: es un contador, no un registro de personas (RGPD art. 5.1.c y 25). Se cuenta en la portada del salón, con `after()`; las precargas y los robots conocidos no cuentan. Solo el owner lee los contadores (RLS).

## Alternativas descartadas
- **Generar el PDF con el navegador (`window.print`)**: depende del navegador y de la impresora, y no se puede probar.
- **`pdfkit`**: trae su propio empaquetado de fuentes (AFM) que Next.js recorta mal; `pdf-lib` es puro JavaScript.
- **Bucket público de Supabase**: las imágenes saldrían de otro dominio y habría que ampliar la CSP.
- **Subir la imagen directo a Storage desde el navegador**: se saltaría la validación y la limpieza de EXIF.
- **Mapa incrustado**: carga recursos de terceros antes de que la persona lo pida.

## Consecuencias
- Cuatro dependencias nuevas en `apps/web`: `qrcode-generator`, `pdf-lib`, `@pdf-lib/fontkit` y `sharp`; `jsqr` solo para tests. Todas con licencia MIT o Apache-2.0, versión fija.
- El límite de 4 MB por foto viene del tamaño de petición de las funciones de Vercel (4,5 MB). Una foto de móvil sin reducir suele pesar más: la mejora es reducirla en el navegador antes de enviarla (ver `docs/06-limitaciones-y-mejoras.md`).
- El contador de visitas es aproximado (sin cookies no se distinguen visitantes que repiten) y no mide reservas por origen.
- Las fuentes `.ttf` duplican (en otro formato) las de `public/fonts`: si cambia la tipografía, hay que volver a convertirlas.
