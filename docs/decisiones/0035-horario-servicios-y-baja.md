# ADR 0035 · Horario en filas, eliminar servicios con citas y baja aparte

Fecha: 2026-12-07 · Estado: aceptada · Requisitos: RF-05, RF-12, RF-10, RF-65, RNF-62

## Contexto
Jordi revisó el panel en un móvil de 375 px. Horario medía unos 2.000 px (una tarjeta por día con selectores apilados), «Editar» y «Eliminar» eran dos textos pegados en Servicios, y «Dar de baja el salón» era un botón gris igual que «Importar datos» y estaba justo debajo.

## Decisión
- **Horario**: una fila por día, con el interruptor «Abierto» y los tramos en una línea (`09:30 – 14:00` y, si hay descanso, `16:00 – 20:00`). Las etiquetas de cada hora siguen existiendo, ocultas a la vista pero leídas por los lectores de pantalla. Un botón «Copiar a todos los días» en la fila del lunes copia su horario a toda la semana. Las validaciones no cambian (el cierre posterior a la apertura, la tarde después del descanso).
- **Servicios**: «Editar» es un botón secundario de 44 px. «Eliminar» sale de la lista y vive al final de la pantalla de edición, separado. La confirmación dice qué pasa: sin citas, el servicio se elimina (si tuvo citas pasadas se oculta y se conserva el historial, como ya hacía `delete_service`); **con citas reservadas desde hoy no se puede eliminar**, se ofrece «Desactivar el servicio» (deja de ofrecerse y las citas se mantienen). La comprobación se hace también en la acción del servidor.
- **Baja del salón**: al final de «Tus datos», en su propia zona separada, con el color de error de los tokens y el texto de lo que se borra y que no se puede deshacer. La pantalla de baja ya pedía descargar los datos, marcar la confirmación y dejaba un tiempo de espera; su botón final también va en color de error.

## Consecuencias
- Sin cambios de base de datos.
- Los e2e de horario, servicios y baja se actualizan; el de servicios incluye el caso con cita reservada.
