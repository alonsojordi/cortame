# 0044 · Errores del formulario más ligeros y confirmación sin parámetros

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RF-50, RNF-60, RNF-62

## Contexto
El formulario de reserva mostraba mucho rojo (barra lateral, etiqueta, borde y mensaje largo a la vez) y marcaba «Móvil» aunque la persona ya hubiera escrito el email. La URL de confirmación llevaba `?nueva=1&sinemail=1`, que se quedaba en el historial y se copiaba al compartir el enlace.

## Decisiones
1. **Un error, tres señales.** Resumen arriba con enlaces a cada campo, borde del campo y un mensaje corto de una línea. Sin barra lateral ni etiqueta roja.
2. **Móvil o email.** Si el error es «al menos uno» y ya hay email, el móvil no se marca.
3. **Mensajes cortos** («Revisa el móvil: tiene 9 cifras.»).
4. **Confirmación sin parámetros.** Tras reservar se guarda una cookie `cortame_cita_nueva` (httpOnly, 60 s, solo en la ruta de esa cita). El proxy la lee en la primera carga GET (no en precargas), la borra y pasa el estado a la página por una cabecera interna que siempre se elimina de la petición entrante. Al recargar ya no sale «Reservado». No contiene datos personales.
5. **Nombres de acciones.** «Cancelar la cita» → «Sí, cancelar la cita» / «No, mantener la cita» en los cinco idiomas.
