# 0044 · Errores del formulario más ligeros y confirmación sin parámetros

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RF-50, RNF-60, RNF-62

## Contexto
El formulario de reserva mostraba mucho rojo (barra lateral, etiqueta, borde y mensaje largo a la vez) y marcaba «Móvil» aunque la persona ya hubiera escrito el email. La URL de confirmación llevaba `?nueva=1&sinemail=1`, que se quedaba en el historial y se copiaba al compartir el enlace.

## Decisiones
1. **Un error, tres señales.** Resumen arriba con enlaces a cada campo, borde del campo y un mensaje corto de una línea. Sin barra lateral ni etiqueta roja.
2. **Móvil o email.** Si el error es «al menos uno» y ya hay email, el móvil no se marca.
3. **Mensajes cortos** («Revisa el móvil: tiene 9 cifras.»).
4. **Confirmación sin parámetros.** Tras reservar se guarda una cookie `cortame_cita_nueva` (60 s, solo en la ruta de esa cita) que dice «con-email» o «sin-email». La página la lee y un trocito de cliente la borra al cargarse, así que una recarga ya no muestra «Reservado». Se probó que el proxy la borrase, pero la redirección de la acción de servidor consulta la página desde el servidor y el navegador no recibía el borrado. La cookie no es httpOnly (hace falta borrarla desde el navegador) y no identifica a nadie.
5. **Nombres de acciones.** «Cancelar la cita» → «Sí, cancelar la cita» / «No, mantener la cita» en los cinco idiomas.
