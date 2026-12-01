# ADR 0023 · Exportación completa del salón y registro de actividad

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0021 (fichas), 0022 (avisos) · Requisitos: RF-62, RF-64, RNF-40, RNF-41 (RF-63 se añade en el apartado «Importación» de abajo; RF-65 se añade en el apartado «Baja del salón» de abajo) · RGPD art. 20 (portabilidad) y art. 5.1.f y 32 (seguridad)

## Contexto
Cambiar de agenda es lo que más cuesta, y «tus datos son tuyos» tiene que ser una función, no un eslogan. Además, el propietario debe poder ver quién ha tocado datos sensibles. El prompt 9 se reparte en tres PR: este (exportar y auditar), la importación (RF-63) y la baja del salón (RF-65).

## Decisión
**Exportar** (`/api/exportar/<salón>`, pantalla «Tus datos»). Un ZIP con `clientes.csv`, `citas.csv`, `servicios.csv`, `equipo.csv`, `notas-tecnicas.csv`, `citas-futuras.ics` y un `LEEME.txt`.
- Solo el propietario, con el segundo factor verificado si lo tiene (son datos personales de todos sus clientes). Recepción y profesionales no lo ven ni en el menú ni por URL (403).
- Se lee con la sesión de quien exporta, así que la RLS decide qué sale; nunca hay datos de otro salón. Se pide por páginas de 1000 filas (límite de PostgREST) y si algo falla se devuelve error en vez de un archivo a medias.
- **CSV** (RFC 4180): UTF-8 con BOM para que Excel respete las tildes; CRLF. **Inyección de fórmulas** (OWASP «CSV Injection»): un texto que empieza por `=`, `+`, `-`, `@`, tabulador o retorno de carro lleva una comilla simple delante. Se exceptúa un móvil en formato E.164 (`+34600111222`), que no es una fórmula, y los números reales.
- Fechas y horas en columnas separadas y en la zona del salón (`fecha`, `hora_inicio`, `hora_fin`): se abren bien en Excel y son lo que leerá la importación.
- **ICS** (RFC 5545): solo citas futuras pendientes o confirmadas, un evento por cita.
- **ZIP** escrito a mano (`server/export/zip.ts`, ~100 líneas con `node:zlib`): no se añade una dependencia por algo tan pequeño. Sin ZIP64: si un salón superara 4 GB, falla con claridad.
- Nombre del archivo sin datos personales: `cortame-datos-AAAA-MM-DD.zip`.

**Registro de actividad** (`public.audit_log`, solo lectura para el propietario).
- Guarda salón, cuenta que actuó, acción y hora. **Nada de datos de clientes** (RNF-41): ni nombre ni teléfono. La web convierte el id de cuenta en el nombre del profesional o en su rol al mostrarlo.
- Acciones: exportación completa, exportación de los datos de un cliente (RF-60), supresión y unión de fichas, limpieza automática de clientes inactivos, altas y bajas de cuentas del equipo y de profesionales.
- **Inmutable** (RNF-40): nadie escribe con insert/update/delete desde la API; un disparador rechaza cambios y borrados, y `truncate`, incluso con la clave secreta. Solo desaparece en bloque al borrar el salón (la baja, RF-65, deja un justificante aparte).
- Se escribe desde disparadores en `memberships`, `staff` y `clients` (sin tocar las funciones de P6) y desde `record_audit()`, que solo admite `export` (propietario con MFA) y `client_exported` (propietario o recepción, igual que exportar una ficha). Las exportaciones apuntan **antes** de entregar: sin registro no hay descarga.
- Los salones de demostración no registran nada: se rehacen cada día.
- Altas, bajas y cambios de rol de cuentas del equipo, **también de otros propietarios**: un copropietario con acceso a la exportación no puede aparecer sin rastro. Solo se salta la primera cuenta del salón (la que lo crea).
- **Borrar el salón borra su registro** (cascada): es coherente con borrar todos los datos, y la prueba de quién y cuándo la dará el justificante de la baja (RF-65, tercer PR), guardado sin datos personales.
- Una exportación por minuto y salón (se comprueba contra el propio registro) y un tope de 50.000 filas por tabla.

## Alternativas descartadas
- Una librería de ZIP o de CSV: más superficie de ataque y más peso para ~150 líneas con tests.
- Exportar con la clave secreta: se perdería la RLS como segunda barrera.
- Registrar el nombre del cliente en el registro (por ejemplo «suprimió a Ana»): convertiría el registro en otra copia de datos personales que no se puede borrar.

## Consecuencias
- El registro guarda ids de cuenta (seudónimos) hasta que se borre el salón. Está en el registro de tratamientos.
- La importación (RF-63) leerá el mismo formato de `clientes.csv` y `citas.csv`.

## Importación (RF-63, segundo PR del prompt 9)

**Decisión.** Importar clientes o citas futuras desde un CSV, en tres pasos (`/panel/salones/<salón>/datos/importar`): elegir el archivo, ver dónde está cada dato (se proponen las columnas por su nombre) y revisar una vista previa antes de crear nada. Solo el propietario con el segundo factor.
- **Solo CSV, sin .xlsx.** Excel y las agendas anteriores guardan en «CSV UTF-8». Leer .xlsx obligaría a añadir una librería (un ZIP con XML) y a vigilar sus fallos de seguridad; el beneficio no lo justifica en esta fase. El lector propio (`parseCsv`, RFC 4180) acepta coma, punto y coma o tabulador, BOM y saltos de línea CRLF, LF o CR, y deshace la comilla que la exportación pone delante de las fórmulas, así que el archivo exportado se importa tal cual.
- **Dos tipos de archivo.** Clientes (nombre, móvil, email) y citas (fecha, hora, cliente, móvil, email, servicio, profesional). La fecha puede traer la hora («15/12/2026 10:30»); se aceptan `AAAA-MM-DD`, `DD/MM/AAAA`, `DD-MM-AA` y `DD.MM.AAAA`. Se interpretan en la zona horaria del salón (ADR 0008). Un servicio o profesional sin columna, o con la celda vacía, usa el que se elija por defecto.
- **Validación en `packages/core`** (`buildImportPlan`, funciones puras con tests): móvil a E.164, email, nombre, fechas que existen, citas que no han pasado, servicio y profesional que existen en el salón, móviles repetidos en el archivo (se salta la repetida) y clientes que ya existen (se reutilizan, **su ficha no se cambia**). Una fila con un fallo no se importa y se lista con su número de fila; las demás sí. El **informe de errores** descargable lleva solo el número de fila y el motivo, nunca datos de clientes.
- **Límites.** 1 MB y 2.000 filas por archivo. La función de Postgres corre en una transacción y la API de Supabase corta las consultas a los 8 segundos (https://supabase.com/docs/guides/database/postgres/timeouts); 2.000 filas entran con holgura y para más basta partir el archivo.
- **El servidor lo vuelve a validar todo** en cada paso (leer, vista previa e importar): la vista previa del navegador no vale como prueba. La función `public.import_data` vuelve a comprobar permisos, tamaño del lote y servicio/profesional, y escribe con restricciones de tabla como última barrera.
- **Lote atómico y anti-solape sin forzar.** `import_data` crea un lote (`import_batches`) y marca con él los clientes y citas que crea. Cada cita se inserta en un subbloque: si choca con otra del profesional (restricción de exclusión, RF-22), se deshace solo esa cita (y el cliente que se hubiera creado para ella) y se devuelve en la lista de conflictos con su número de fila. Es el mismo camino que la cita manual: fuente `manual`, estado confirmada y duración del servicio.
- **Deshacer** (`undo_import`): borra las citas del lote que siguen pendientes o confirmadas y en el futuro, y los clientes del lote que siguen sin citas, notas privadas ni notas técnicas. Lo que ya se usó se conserva. Un lote se deshace una sola vez. Deshacer no se apunta como «unir fichas» (variable de transacción `app.skip_client_audit`).
- **Registro de actividad:** `import` y `import_undone`, sin datos de clientes. Los lotes (`import_batches`) llevan solo cuentas y números; los lee el propietario.

**Alternativas descartadas.** Importar en el navegador con la clave pública (se perdería la comprobación de permisos y la transacción); guardar el archivo en el servidor entre la vista previa y la importación (sería otra copia de datos personales; el navegador lo reenvía en cada paso); borrar todo el lote al deshacer sin mirar si ya se usó (se perdería historial).

**Consecuencias.** Las filas con un estado «cancelada» de un `citas.csv` exportado se importarían como confirmadas si son futuras: antes de importar un archivo de Cortame conviene quitarlas. Mejora posible: leer la columna `estado`.


## Baja del salón (RF-65, tercer PR del prompt 9)

**Decisión.** El propietario (con el segundo factor) puede dar de baja el salón desde `/panel/salones/<salón>/datos/baja`. El borrado es definitivo, pero con tres frenos y una prueba:
- **Exportar primero.** La petición se rechaza si el registro de actividad no tiene una descarga de datos (`export`) de los últimos 7 días (error `55000`). Se comprueba en Postgres, no solo en la pantalla.
- **Espera elegida: 1, 7, 14 o 30 días** (`wait_days` entre 1 y 30). Durante la espera el salón sigue funcionando y se puede cancelar; un aviso lo recuerda en todas las pantallas del salón.
- **Ejecución automática.** Una tarea diaria de Vercel (`vercel.json`, `/api/cron/bajas`, 04:17 UTC) borra los salones cuya espera ha terminado. La ruta exige `Authorization: Bearer <CRON_SECRET>` (https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs), lo compara en tiempo constante y responde 404 sin la clave. Si la tarea falla, el propietario puede pulsar «Borrar el salón ahora» cuando la espera ha terminado. Antes de borrar la fila del salón se eliminan sus archivos de Storage por la API de Storage (Supabase no deja borrar `storage.objects` con SQL: https://supabase.com/docs/guides/storage/management/delete-objects).
- **Justificante público** (`/baja/<código>`, no indexable, tabla `deletion_receipts`): fechas, estado (pendiente, cancelada, ejecutada), cuántas fichas, citas, servicios y profesionales había, una referencia SHA-256 del id del salón y una huella SHA-256 recalculable de todo lo anterior. **No lleva datos personales ni el nombre del salón.** Cualquiera que tenga el enlace puede comprobarlo; el código es un UUID aleatorio. La tabla no tiene permisos directos: solo se lee con `verify_deletion_receipt`.
- **Registro de actividad:** `deletion_requested` y `deletion_cancelled`. El registro desaparece con el salón; la prueba queda en el justificante.
- **Qué no se borra:** la cuenta personal del propietario (puede crear otro salón). Las demos no se pueden dar de baja.

**Alternativas descartadas.** Borrar al momento (sin margen para arrepentirse); enviar el justificante por correo (hace falta el correo propio, P4; mientras tanto se muestra el enlace); un justificante con el nombre del salón (sería un dato personal que sobrevive al borrado).

**Consecuencias.** Las copias de seguridad de Supabase quedan fuera: el plan gratuito no las hace (ver docs/06).
