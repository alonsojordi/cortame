# ADR 0023 · Exportación completa del salón y registro de actividad

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0021 (fichas), 0022 (avisos) · Requisitos: RF-62, RF-64, RNF-40, RNF-41 (RF-63 y RF-65 llegan en los PR siguientes) · RGPD art. 20 (portabilidad) y art. 5.1.f y 32 (seguridad)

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
