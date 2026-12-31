# ADR 0059: registro de actividad más completo y baja inmediata comprobada en la base de datos

- Estado: aceptada
- Fecha: 2026-12-31
- Requisitos: RF-64 (registro de actividad), RF-65 (baja del salón)

## Contexto

El registro de actividad (ADR 0023) no recogía los cambios de servicios ni del horario, y «Borrar ya» (`deleteNow`) comprobaba que la baja había vencido leyendo la tabla `salon_deletions`, algo que solo funcionaba porque la RLS devuelve esa fila únicamente al propietario con segundo factor. Era correcto, pero implícito: un cambio futuro en las políticas habría roto la comprobación sin avisar.

## Decisión

1. **Tres acciones nuevas** en `audit_log`: `service_added`, `service_removed` y `hours_changed`, apuntadas por disparadores. «Quitar» incluye archivar un servicio con citas. Guardar el horario borra e inserta varias filas, así que se apunta **una sola vez por transacción** (también si se cambia una fila directamente). No se apunta lo que ocurre en la misma transacción que crea el salón (su horario por defecto). Los servicios de plantilla del alta se guardan uno a uno, cada uno en su transacción, así que sí quedan apuntados. Los tramos propios de un profesional no cuentan como cambio de horario del salón.
2. **`public.owner_deletion_due(p_salon_id)`**: función `security definer` (con `search_path` vacío) que exige propietario, segundo factor y salón que no sea de demostración (42501 si no), P0002 si no hay baja pedida y devuelve si la espera ha vencido. `deleteNow` la llama con la sesión de quien pide, antes de usar la clave secreta. `executeSalonDeletion` mantiene su propia comprobación con `due_salon_deletions()` y `execute_salon_deletion` sigue exigiendo que la baja venza.
3. Las bajas ejecutadas no se apuntan en el registro: el registro se borra con el salón. Queda el justificante (ADR 0023).

## Consecuencias

- La comprobación de «Borrar ya» ya no depende de una política RLS.
- El registro muestra más actividad del salón, con textos en los cinco idiomas.
- Siguen sin registrarse los accesos ni las acciones de los clientes por su enlace, y la acción `export` aún puede anotarla el propio propietario (docs/06).
