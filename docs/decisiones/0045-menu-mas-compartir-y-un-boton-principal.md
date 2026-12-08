# 0045 · Menú «Más» como hoja, Compartir en lista y un solo botón principal

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RNF-60, RNF-62, RF-30

## Contexto
En el móvil, «Más» abría una lista pegada a la barra, sin título ni forma clara de cerrarla. Compartir repetía botones largos por canal. Algunas pantallas tenían dos botones rellenos que competían, y había etiquetas de 12,8 px.

## Decisiones
1. **«Más» es una hoja modal.** Un `<dialog>` abierto con `showModal()`: sale desde abajo, con título «Más» y botón «Cerrar» (44 px). El navegador atrapa el foco, Escape y el toque en el fondo la cierran y el foco vuelve al botón «Más». Cada sección lleva un icono propio de trazo recto (esquinas rectas, sin relleno). Sin animación de entrada; sin JavaScript sigue saliendo el menú desplegado.
2. **Compartir en lista.** Cada canal es una fila: el nombre a la izquierda y «Copiar» a la derecha (el nombre accesible sigue siendo «Copiar enlace de …»). Al copiar, un aviso `role="status"` dice «Copiado». Las secciones de la página llevan más separación (también «De dónde llegan las visitas»).
3. **Un solo botón principal relleno por pantalla.** En Inicio manda, por orden: el botón de los primeros pasos, «Ha llegado» de la primera cita que lo tenga y «Nueva cita». Los demás van en secundario. Servicios, Compartir y Tus datos ya tenían uno; `e2e/un-boton-principal.spec.ts` lo vigila.
4. **Etiquetas de 16 px como mínimo** en las cifras de Inicio y en los enlaces «Volver» (`.breadcrumb`).
