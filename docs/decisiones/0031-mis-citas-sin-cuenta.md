# ADR 0031 · «Mis citas» sin cuenta

Fecha: 2026-12-06 · Estado: aceptada · Relacionada: ADR 0013, 0018, 0019, 0025 · Requisitos: RF-3E, RF-33, RF-35, RF-39, RNF-54

## Contexto
Jordi quiere que el cliente vea sus citas próximas y pasadas, y pueda cancelarlas o repetirlas, sin complicarle la vida. La decisión del 2026-11-30 es que el cliente reserva sin cuenta (RF-33) y que iniciar sesión con Google sería opcional y llegaría más adelante. Google aún no está implementado (falta la credencial de Jordi) y el enlace mágico se descartó por lento.

## Decisión
- **El dispositivo recuerda las citas.** Al reservar, el servidor guarda el enlace de gestión (el token de 256 bits, ADR de RF-35) en una cookie `cortame_citas`: `HttpOnly`, `Secure` en HTTPS, `SameSite=Lax`, 90 días, como mucho las 10 últimas.
- **Pantalla `/mis-citas`.** Renderizada en el servidor. Lista «Próximas» y «Anteriores» (las canceladas van con las anteriores). Cada cita lleva a `/cita/<token>`, que ya permite cambiar, cancelar y repetir (RF-35, RF-39). No se duplica esa lógica.
- **Menú del cliente:** tercera opción «Mis citas», entre «Peluquerías» y «Soy peluquería».
- **Quitar del dispositivo:** un botón borra la cookie (no cancela ninguna cita). Útil en un móvil compartido.
- **Privacidad:** no se guarda nada nuevo en la base de datos y no hay ficha de cliente implicada: la lista se lee con los mismos datos mínimos que la página de gestión (nombre dado en la cita, nunca la ficha, ADR 0019). La página lleva `noindex`. El valor de la cookie se valida (formato y máximo) antes de usarse.

## Cookies y RNF-54
La cookie la crea el servidor como consecuencia directa de que la persona reserve, y solo sirve para prestar ese servicio (listar sus citas). Se considera cookie técnica necesaria para un servicio expresamente solicitado (LSSI-CE art. 22.2; guía de cookies de la AEPD), sin banner. Riesgo anotado: la guía exige que las persistentes sean proporcionadas; por eso son 90 días, sin identificadores y borrables desde la propia pantalla. Conviene que el asesor legal lo confirme antes de producción y que la política de cookies la mencione.

## Alternativas descartadas
- **Cuenta con Google o enlace mágico ahora:** más fricción y depende de la credencial de Jordi. Sigue siendo una mejora futura (ver más abajo).
- **`localStorage`:** el token sería legible por cualquier JavaScript de la página (riesgo XSS), y la lista no se pintaría en el servidor.
- **Buscar por móvil o email:** exigiría verificarlos (SMS o correo) para no exponer citas ajenas.

## Consecuencias
- Las citas solo salen en el dispositivo y navegador donde se reservaron. Quien cambie de móvil o borre las cookies conserva el enlace del correo de confirmación.
- Mejora futura: «Continuar con Google» para ver las citas en cualquier dispositivo (se anota en `docs/06-limitaciones-y-mejoras.md`).
