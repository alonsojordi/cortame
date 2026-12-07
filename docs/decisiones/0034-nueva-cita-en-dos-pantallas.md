# ADR 0034 · Nueva cita desde el panel en dos pantallas y duración que ve el cliente

Fecha: 2026-12-07 · Estado: aceptada · Requisitos: RF-21, RF-28, RF-31, RF-32, RF-13; amplía ADR 0033

## Contexto
Apuntar a alguien que llama por teléfono pasaba por cuatro pantallas (servicio, profesional, día y hora, datos). Además, en Servicios una «Corte y barba» salía con 45 min y en Nueva cita con 40: no era un fallo, sino dos cálculos distintos. Servicios sumaba el **margen de limpieza** (RF-13, 5 min) a la duración y la reserva mostraba solo las fases. La agenda sí ocupa el margen (un bloque de 45 min).

## Decisión
- **Dos pantallas**: (1) servicio, profesional y horas, juntos; (2) los datos del cliente. Los servicios y el profesional son botones de elección (como la reserva pública); «Me da igual» es la opción marcada por defecto y solo aparece marcado quien se ha elegido de verdad (por ejemplo, desde su columna de la agenda). Con una sola persona posible no se pregunta.
- **Con «me da igual»**, la cita va a la primera persona libre a esa hora **a la que quien apunta puede apuntar** (`getAvailability` admite `onlyStaff`; la RLS y `can_manage_agenda` siguen comprobándolo en Postgres).
- **Duración**: en todas las pantallas se muestra la que ve el cliente (suma de fases). El margen de limpieza se enseña aparte («+ 5 min de margen») en la lista de Servicios y en el formulario de servicio. La agenda sigue ocupando fases y margen.

## Consecuencias
- Se reutiliza `TimePicker` (selector de horas de ADR 0018 y B3). No hay cambios de base de datos.
- Los e2e que seguían los cuatro pasos pasan a dos.
