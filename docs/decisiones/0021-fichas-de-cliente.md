# ADR 0021 · Fichas de cliente: notas, historial, unir y suprimir

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0019, 0018 (textos legales) · Requisitos: RF-24, RF-25, RF-60, RF-04; base de RF-2A · RGPD art. 15, 16, 17 y 20 (https://eur-lex.europa.eu/eli/reg/2016/679/oj)

## Contexto
Existía `public.clients` (un cliente por móvil dentro de cada salón) y las citas se enlazaban con él, pero el salón no tenía pantalla para ver a sus clientes, anotar cosas ni atender los derechos del cliente. Sin ficha, el salón no puede dejar la libreta.

## Decisión
**Pantallas** (panel del salón, «Clientes»): lista con búsqueda por nombre o teléfono, ficha, editar contacto, unir fichas y suprimir datos. Desde la cita de la agenda y de «Hoy» hay un enlace a la ficha.

**Datos.**
- `clients.notes`: notas privadas (hasta 2000 caracteres), solo para el equipo.
- `client_notes`: notas técnicas con fecha (fórmulas de color), texto libre. Base de RF-2A, que será una ficha estructurada.
- El historial, las ausencias (`no_show`) y las cancelaciones se calculan de `appointments`; no se duplican en columnas.

**Quién puede qué (RF-04).** La pregunta del requisito («qué ve un profesional frente a recepción y propietario») no estaba cerrada. Decisión de Jordi (2026-12-01): cada profesional ve todas las fichas de los clientes de su peluquería, y nunca las de otra. Es además lo más sencillo y no rompe la agenda, que ya enseña el teléfono de cada cita a todo el equipo:

| Acción | Propietario | Recepción | Profesional |
| --- | --- | --- | --- |
| Ver lista, fichas e historial | sí | sí | sí |
| Escribir notas privadas y técnicas | sí | sí | sí |
| Borrar una nota técnica | sí | sí | solo la suya |
| Editar contacto y unir fichas | sí | sí | no |
| Exportar los datos de un cliente | sí | sí | no |
| Suprimir los datos de un cliente | sí | no | no |

El propietario necesita además el segundo factor si lo tiene o si ya no se puede aplazar (`app.owner_mfa_ok()`, ADR 0007 y 0010). Si en el futuro un profesional debe ver solo a sus propios clientes, se cambia la política `clients_select_members`; hay que revisar entonces la agenda, que lee el teléfono de la ficha.

**Escrituras solo por funciones.** Nadie escribe en `clients` ni en `client_notes` directamente: `set_client_notes`, `add_client_note`, `delete_client_note`, `update_client_contact`, `merge_clients` y `erase_client` son `security definer` con `search_path = ''`, comprueban el rol y bloquean la fila (`for update`) antes de cambiarla.

**Buscar.** La lista se trae entera (hasta 2000 fichas, de sobra para 1 a 5 personas) y se filtra en el navegador con `packages/core` (`searchClients`), no con un formulario GET, para que el nombre o el teléfono buscado nunca viaje en una URL ni llegue a los logs: minúsculas, sin tildes, cada palabra en el nombre o un trozo del teléfono con o sin prefijo. Es la misma regla que `app.search_fold`. Con salones muy grandes habría que buscar en Postgres.

**Unir fichas.** Las citas y notas técnicas de la ficha duplicada pasan a la que se queda; las notas privadas se juntan; el contacto de la que se queda no cambia (si le falta el email, toma el de la duplicada). Los datos de contacto de cada cita no se tocan (ADR 0019). No se puede deshacer, por eso hay una pantalla de confirmación.

**Suprimir (RGPD art. 17).** No se borra la ficha para no romper la agenda ni el historial: se anonimiza. Nombre, email y notas desaparecen; el móvil pasa a un número ficticio con el prefijo `+999`, que no se asigna a ningún país, para no chocar con el de una persona real y mantener la restricción de unicidad; las citas pasadas pierden `contact_name` y `contact_email`; se borran las notas técnicas. Solo si no hay citas por venir: primero se cancelan. Si esa persona reserva otra vez con su móvil, nace una ficha nueva sin relación con la suprimida. Es idempotente. Un disparador (`app.reject_erased_client`) impide colgar citas nuevas de una ficha suprimida, incluso si una reserva ya había resuelto la ficha cuando se suprimió. El prefijo `+999` se rechaza como móvil real (`normalizePhone` y `update_client_contact`).

**Exportar (art. 15 y 20).** `GET /api/clientes/<salón>/<cliente>` entrega un JSON con la ficha, las citas (con su nombre y email de contacto) y las notas técnicas. El nombre del archivo no lleva datos personales. La exportación de todo el salón en CSV y ZIP es el RF-62.

**Privacidad.** Nada de esto va a logs ni a analítica; los errores solo llevan códigos. Los avisos usan códigos de la URL, nunca nombres.

## Alternativas descartadas
- **Borrar la ficha y sus citas** al suprimir: rompe la agenda, las estadísticas y las ausencias de otros informes.
- **Poner el móvil a `null`** al anonimizar: obligaría a cambiar la restricción de unicidad y toda la lógica de reserva por móvil.
- **Auditoría de quién ve o cambia una ficha** (RF-64): todavía no existe el registro de auditoría; queda anotado en `docs/06` y se hará con RF-64.

## Consecuencias
- Hay que repetir la política de privacidad y el registro de tratamientos (ya actualizado): los datos nuevos son las notas y las notas técnicas.
- Las notas técnicas de color (RF-2A) podrán migrarse a una ficha estructurada sin perder las notas libres.
