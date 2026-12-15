# 02 · Requisitos

Estado: borrador v0.3 · 2026-11-28 · Sustituye a la v0.2 (cambios de ADR 0002).

**Prioridad:** M = imprescindible · S = deseable · C = opcional
**Fase:** 1 = MVP web · 1b = app móvil del salón · 2 = primer trimestre tras lanzamiento · 3 = marketplace y escala

> Regla de alcance: la Fase 1 debe poder usarse de extremo a extremo en un salón real. Todo lo que no sea Fase 1 queda documentado para diseñar bien el modelo de datos desde el principio, pero no se programa todavía.

---

## 0. Por qué seremos mejores que el mercado

Cada requisito marcado con ★ responde a una carencia concreta de las soluciones actuales.

| Carencia del mercado | Nuestra respuesta | Requisitos |
|---|---|---|
| Comisiones sobre clientes que ya eran del salón; reservas online atadas al marketplace | Cuota plana, sin comisión sobre clientes propios; la página de reserva funciona sin marketplace | RF-30, modelo de negocio |
| Permanencia de hecho: cuesta irse y llevarse los datos | Exportación completa en cualquier momento, sin pedir permiso a soporte | RF-62 ★ |
| Coste de cambio desde otra agenda | Importación de clientes y citas desde CSV/Excel | RF-63 ★ |
| Configuración larga | Asistente de 5 minutos con plantillas de servicios por tipo de salón | RF-03 ★ |
| El peluquero no puede tocar el móvil con las manos ocupadas | "Modo silla": acciones grandes, una mano, avisos de retraso con un toque | RF-26, RF-27 ★ |
| No-shows | Confirmación activa, historial de ausencias y depósito solo a reincidentes | RF-43, RF-44, RF-71 ★ |
| Huecos que quedan vacíos tras una cancelación | Lista de espera que avisa por orden y libera el hueco | RF-38 ★ |
| Tinte y otros servicios con tiempos de espera desaprovechados | Servicios por fases: el profesional queda libre durante la exposición | RF-14 |
| Reservar varios servicios en una cita | Servicios combinados en una sola reserva | RF-15 |
| Clientes habituales que repiten siempre lo mismo | "Repetir mi última cita" en un toque | RF-39 ★ |
| Interfaz solo en castellano | Castellano y catalán nativos, también en emails | RF-50 |
| Seguridad y privacidad como letra pequeña | Seguridad verificable: ASVS nivel 2, MFA, registro de auditoría visible para el propietario | §2.1 ★ |

---

## 1. Requisitos funcionales

### 1.1 Cuenta, salón y equipo
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-01 | Registro del responsable con email y verificación. Acceso con **enlace mágico**; passkeys detrás de una bandera cuando Supabase las estabilice (ADR 0002) | M | 1 |
| RF-02 | Crear el salón: nombre, dirección, teléfono, zona horaria (por defecto Europe/Madrid), idioma por defecto y slug público | M | 1 |
| RF-03 | Asistente inicial en ≤ 5 pasos con **plantillas de servicios** (peluquería, barbería, mixto) editables ★ | M | 1 |
| RF-04 | Roles: propietario, profesional y recepción, con permisos distintos | M | 1 |
| RF-05 | Horario semanal del salón y excepciones (festivos, vacaciones) | M | 1 |
| RF-06 | Invitar al equipo por email; revocar acceso al instante | M | 1 |
| RF-07 | Festivos nacionales y autonómicos precargados según la dirección del salón | C | 2 |

### 1.2 Servicios
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-10 | CRUD de servicios: nombre, duración, precio o precio "desde", categoría, activo | M | 1 |
| RF-11 | CRUD de profesionales: nombre, foto opcional, servicios que realiza, duración propia por servicio | M | 1 |
| RF-12 | Horario por profesional, descansos y bloqueos | M | 1 |
| RF-13 | Margen de limpieza o preparación tras cada servicio | M | 1 |
| RF-14 | **Servicios por fases** (aplicación → exposición → acabado). Durante la exposición el profesional puede atender otra cita | M | 1 |
| RF-15 | **Servicios combinados** en una sola reserva (p. ej. tinte + corte), calculando la duración total y el orden | M | 1 |
| RF-16 | Servicios visibles solo internamente (no reservables online) | S | 1 |

### 1.3 Agenda del salón
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-20 | Agenda diaria y semanal, por profesional o conjunta | M | 1 |
| RF-21 | Crear, mover (arrastrar) y cancelar citas manualmente | M | 1 |
| RF-22 | Imposible solapar citas del mismo profesional, garantizado en base de datos | M | 1 |
| RF-23 | Estados: confirmada, pendiente de confirmar, cancelada, completada, no presentado | M | 1 |
| RF-24 | Ficha de cliente: contacto, notas privadas, historial, número de ausencias | M | 1 |
| RF-25 | Búsqueda de clientes por nombre o teléfono | M | 1 |
| RF-26 | **Modo silla** ★: vista "ahora y siguiente" con botones grandes para marcar llegada, finalizar o no presentado | M | 1 |
| RF-27 | **Aviso de retraso** ★: "voy 15 min tarde" con un toque; avisa a los clientes afectados y propone moverse | S | 1 |
| RF-28 | Cliente sin cita (walk-in): alta en 2 toques ocupando el hueco actual | S | 1 |
| RF-29 | Citas recurrentes (cada N semanas) para clientes habituales | S | 2 |
| RF-2A | Ficha técnica de color (fórmulas, tonos, observaciones) | S | 2 |
| RF-2B | Vista de mostrador para tablet | C | 2 |

### 1.4 Reserva pública
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-30 | Página pública del salón por enlace y QR descargable en PDF listo para imprimir | M | 1 |
| RF-31 | Flujo: servicio(s) → profesional o "me da igual" → día y hora → datos → confirmación | M | 1 |
| RF-32 | Huecos calculados en servidor; nunca se muestra un hueco que no exista | M | 1 |
| RF-33 | Reserva sin cuenta: nombre, al menos un medio de contacto (móvil o email; el otro es opcional) y aceptación de la política de privacidad | M | 1 |
| RF-34 | Email de confirmación con archivo de calendario (.ics) y enlace para gestionar la cita | M | 1 |
| RF-35 | Cancelar o cambiar desde el enlace, respetando la antelación mínima del salón | M | 1 |
| RF-3E | «Mis citas»: las citas reservadas desde este dispositivo, próximas y anteriores, sin cuenta; cada una lleva a cambiar, cancelar o repetir (ADR 0031) | S | 1 |
| RF-36 | Antelación mínima y máxima de reserva configurables | M | 1 |
| RF-37 | Dos clientes no pueden reservar el mismo hueco a la vez | M | 1 |
| RF-38 | **Lista de espera** ★: apuntarse a un día lleno; al liberarse un hueco se avisa por orden con plazo para aceptar | S | 2 |
| RF-39 | **Repetir mi última cita** ★: desde el enlace del email anterior, mismo servicio y profesional | S | 1 |
| RF-3A | Enlace de reserva listo para Instagram y para la ficha de Google Business Profile | M | 1 |
| RF-3B | Integración con Reserve with Google (exige ser partner del Actions Center de Google) | C | 3 |
| RF-3C | Política de cancelación del salón visible antes de reservar | M | 1 |
| RF-3D | Buscador de salones en la portada, por nombre o población. Solo salen los salones que lo activan (apagado por defecto); muestra nombre, dirección y enlace de reserva (ADR 0013) | S | 1 |
| RF-3E | Listado público de peluquerías en la página de inicio `/` (`/peluquerias` redirige), con filtro por población y enlace de reserva de cada salón. Mismos salones y datos que el buscador (ADR 0026) | S | 1 |

### 1.5 Notificaciones y confirmación
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-40 | Recordatorio por email (por defecto 24 h antes, configurable) | M | 1 |
| RF-41 | Aviso al salón de nuevas reservas y cancelaciones | M | 1 |
| RF-42 | Plantillas en castellano y catalán según el idioma del cliente | M | 1 |
| RF-43 | **Confirmación activa** ★: el recordatorio pide "confirmo / no puedo ir"; si no responde, el salón lo ve marcado | M | 1 |
| RF-44 | Notificaciones push web al salón (PWA instalada) | S | 1 |
| RF-45 | SMS y WhatsApp, tras confirmar coste por mensaje | S | 2 |
| RF-46 | **Recordar por WhatsApp a mano**: en el Inicio, las citas de mañana con móvil, cada una con un botón que abre WhatsApp con el texto escrito y un enlace de gestión nuevo; la cita queda «Recordada». Cortame no envía nada (ADR 0049) | S | 1 |
| RF-47 | **Primeros pasos**: en el Inicio del propietario, lista de cuatro pasos (servicios, horario, equipo o «trabajo solo», compartir el enlace), cada uno con enlace a su pantalla y marcado solo al hacerse; se puede cerrar y desaparece al completarse. El estado se guarda en el salón (ADR 0050) | S | 1 |
| RF-48 | **Aviso para instalar la app**: en el Inicio del panel, solo en móvil y si no está instalada, un aviso con botón «Instalar Cortame» (Android) o los dos pasos de «Añadir a pantalla de inicio» (iPhone); se cierra para siempre en ese dispositivo (ADR 0051) | S | 1 |

### 1.6 Idiomas
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-50 | Interfaz, página pública y emails en castellano y catalán nativos; cada persona elige su idioma | M | 1 |
| RF-51 | Textos externalizados (formato ICU); añadir idioma sin tocar código | M | 1 |
| RF-52 | Más idiomas con traducción automática marcada como tal (de inicio inglés, alemán y árabe, con soporte RTL); revisión humana posterior (ADR 0002) | S | 1 |

### 1.7 Datos, privacidad y portabilidad
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-60 | Exportar y suprimir datos de un cliente a petición (derechos RGPD) | M | 1 |
| RF-61 | Política de privacidad, aviso legal, política de cookies y declaración de accesibilidad | M | 1 |
| RF-62 | **Exportación completa del salón** ★ (clientes, citas, servicios) en CSV e ICS, en cualquier momento | M | 1 |
| RF-63 | **Importación** ★ de clientes y citas futuras desde CSV/Excel, con vista previa y validación | S | 1 |
| RF-64 | Registro de auditoría visible para el propietario: quién hizo qué y cuándo | S | 1 |
| RF-65 | Baja del salón con exportación previa y borrado verificable | M | 1 |

### 1.8 App móvil del salón (iOS y Android)
Fase **1b**: se construye tras validar la web en la beta. Comparte lógica con la web (`packages/core`).
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-80 | Inicio de sesión con la misma cuenta que la web; sesión persistente segura | M | 1b |
| RF-81 | Agenda del día y de la semana del profesional | M | 1b |
| RF-82 | Modo silla nativo con hápticos y botones a una mano | M | 1b |
| RF-83 | Notificaciones push nativas: nueva reserva, cancelación, cliente sin confirmar | M | 1b |
| RF-84 | Agenda del día disponible sin conexión, con sincronización al volver la red | M | 1b |
| RF-85 | Aviso de retraso desde la app | M | 1b |
| RF-86 | Acceso rápido desde el icono (acciones rápidas: "siguiente cita", "avisar retraso") | S | 1b |
| RF-87 | Widget o pantalla de bloqueo con la siguiente cita | C | 2 |
| RF-88 | App del cliente (búsqueda, historial, repetir cita) junto al marketplace | M | 3 |

### 1.9 Pagos y negocio (fases posteriores)
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RF-70 | Suscripción del salón con Stripe Billing (alta, cambio de plan, facturas) | M | 2 |
| RF-71 | **Depósito inteligente** ★: exigir señal solo a clientes con ausencias previas o en servicios largos | S | 2 |
| RF-72 | Informes: ocupación, ausencias, servicios más vendidos, clientes que no vuelven | S | 2 |
| RF-73 | Marketplace por ciudad, reseñas verificadas (solo tras cita completada), huecos de última hora | M | 3 |
| RF-74 | Facturación conforme a Verifactu, solo si decidimos emitir tickets o facturas desde la app | C | 3 |

---

## 2. Requisitos no funcionales

### 2.1 Seguridad
Objetivo: **OWASP ASVS 5.0 nivel 2** para la web y la API; **OWASP MASVS** si se publican apps nativas.

**Identidad y sesiones**
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-01 | MFA (TOTP) para el rol propietario (iteración 1): se puede aplazar con un recordatorio y, una vez activada, es obligatoria en cada sesión (ADR 0007). Fuera del modo prueba, es obligatoria desde la primera cita del salón (ADR 0010). Obligatoria para la administración de la plataforma (ADR 0006). Passkeys (WebAuthn) como mejora detrás de una bandera, prioridad S (ADR 0002) | M | 1 |
| RNF-02 | Enlaces mágicos de un solo uso con caducidad corta; sin enumeración de cuentas en registro, login y recuperación | M | 1 |
| RNF-03 | Cookies de sesión HttpOnly, Secure y SameSite; rotación al iniciar sesión; cierre remoto de sesiones | M | 1 |
| RNF-04 | Bloqueo progresivo ante intentos fallidos y alertas de inicio de sesión nuevo | M | 1 |

**Aislamiento y datos**
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-10 | Multi-tenant con RLS en todas las tablas; cada fila lleva el salón al que pertenece | M | 1 |
| RNF-11 | Tests automáticos de RLS en CI que intentan accesos cruzados entre salones y deben fallar | M | 1 |
| RNF-12 | Clave `service_role` solo en funciones de servidor concretas; funciones `SECURITY DEFINER` mínimas y con `search_path` fijado | M | 1 |
| RNF-13 | Anti-solape garantizado con restricción de exclusión en Postgres, no solo en código | M | 1 |
| RNF-14 | Tokens de gestión de cita aleatorios (≥128 bits), con caducidad, guardados con hash | M | 1 |
| RNF-15 | Cifrado en tránsito (TLS) y en reposo; notas privadas con cifrado adicional a nivel de aplicación | S | 2 |

**Entrada, salida y navegador**
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-20 | Validación de todas las entradas en servidor con esquemas tipados | M | 1 |
| RNF-21 | CSP estricta con nonces, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors | M | 1 |
| RNF-22 | Límite de tasa por IP y por salón en reserva pública, login y envío de emails | M | 1 |
| RNF-23 | Antibots sin rompecabezas visuales (desafío invisible) en la reserva pública | M | 1 |
| RNF-24 | Ningún recurso de terceros en el navegador: fuentes, iconos y scripts servidos desde nuestro dominio | M | 1 |

**Cadena de suministro y desarrollo**
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-30 | 2FA en GitHub, Supabase, Vercel/Cloudflare, Stripe y dominio | M | 1 |
| RNF-31 | Rama principal protegida: PR obligatorio, CI en verde, sin push directo | M | 1 |
| RNF-32 | Escaneo de secretos con push protection, Dependabot y análisis estático (CodeQL) | M | 1 |
| RNF-33 | Lockfile versionado; dependencias nuevas revisadas antes de añadirlas | M | 1 |
| RNF-34 | SBOM generado en cada release | S | 2 |
| RNF-35 | Entornos separados (desarrollo, preproducción, producción) con proyectos y claves distintos | M | 1 |

**Operación y respuesta**
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-40 | Registro de auditoría inmutable de acciones sensibles | M | 1 |
| RNF-41 | Logs y errores sin datos personales (depuración de PII antes de enviar a Sentry) | M | 1 |
| RNF-42 | Copias de seguridad diarias con prueba de restauración trimestral; recuperación a un punto en el tiempo en producción | M | 1 |
| RNF-43 | Procedimiento de gestión de brechas, con notificación a la AEPD en 72 h cuando proceda (art. 33 RGPD) | M | 1 |
| RNF-44 | `security.txt` y canal de divulgación responsable | S | 1 |
| RNF-45 | Pentest externo o revisión independiente antes de abrir a salones de pago | S | 2 |

**App móvil**
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-46 | OWASP MASVS con perfil MAS-L1 como mínimo | M | 1b |
| RNF-47 | Tokens solo en almacenamiento seguro del sistema (Keychain/Keystore) | M | 1b |
| RNF-48 | Caché sin conexión cifrada y borrada al cerrar sesión | M | 1b |
| RNF-49 | Etiquetas de privacidad de App Store y sección de seguridad de datos de Google Play coherentes con el registro de tratamientos | M | 1b |

### 2.2 Privacidad y cumplimiento (RGPD, LOPDGDD, LSSI-CE)
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-50 | Minimización: solo los datos necesarios para la cita; nada de fecha de nacimiento ni datos de salud | M | 1 |
| RNF-51 | Registro de actividades de tratamiento y análisis de riesgos documentado; valorar si procede EIPD | M | 1 |
| RNF-52 | Contrato de encargo de tratamiento (art. 28 RGPD) aceptado por el salón al registrarse | M | 1 |
| RNF-53 | Datos alojados en la UE; todos los proveedores con DPA y región UE | M | 1 |
| RNF-54 | Analítica sin cookies; solo cookies técnicas, sin banner necesario si no hay otras | M | 1 |
| RNF-55 | Conservación definida: clientes sin actividad en N meses se anonimizan (N configurable por el salón) | S | 1 |
| RNF-56 | Lista de subencargados pública y aviso a los salones antes de cambios | M | 1 |

### 2.3 Accesibilidad
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-60 | WCAG 2.2 AA en toda la app y los emails | M | 1 |
| RNF-61 | Tests automáticos de accesibilidad (axe) en CI y revisión manual con VoiceOver y TalkBack por release | M | 1 |
| RNF-62 | Objetivos táctiles ≥ 44 px, foco visible, respeto de `prefers-reduced-motion` y tamaño de texto del sistema | M | 1 |
| RNF-63 | Declaración de accesibilidad publicada | S | 1 |

### 2.4 Rendimiento y disponibilidad
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-70 | Página pública: LCP < 2,5 s, INP < 200 ms y CLS < 0,1 en móvil de gama media con 4G | M | 1 |
| RNF-71 | Presupuesto de JavaScript en la página pública (objetivo < 100 KB comprimido) | S | 1 |
| RNF-72 | Cálculo de huecos < 300 ms para 5 profesionales y 60 días | S | 1 |
| RNF-73 | Agenda del día disponible sin conexión en modo lectura | S | 1 |
| RNF-74 | Monitorización de disponibilidad y página de estado pública | S | 2 |

### 2.5 Calidad y mantenimiento
| ID | Requisito | Prio | Fase |
|---|---|---|---|
| RNF-80 | TypeScript estricto, ESLint y Prettier; sin `any` | M | 1 |
| RNF-81 | Lógica de huecos como módulo puro con tests unitarios y tests basados en propiedades (cambios de hora, solapes, fases) | M | 1 |
| RNF-82 | Tests E2E (Playwright) del flujo de reserva y de la agenda en Chrome, Safari y Firefox | M | 1 |
| RNF-83 | CI: lint, tipos, tests, RLS, accesibilidad y presupuesto de rendimiento en cada PR | M | 1 |
| RNF-84 | Migraciones de base de datos versionadas y reversibles; nunca cambios manuales en producción | M | 1 |
| RNF-85 | Despliegues de previsualización por PR | S | 1 |
| RNF-86 | Commits convencionales y changelog | S | 1 |
| RNF-87 | Decisiones de arquitectura registradas en `docs/decisiones/` | M | 1 |

---

## 3. Reglas de negocio
1. Un hueco es reservable si el profesional trabaja, no hay bloqueo ni otra cita en sus fases activas, y se respetan las antelaciones mínima y máxima.
2. En servicios por fases, solo las fases activas ocupan al profesional; la exposición ocupa el puesto pero no a la persona.
3. Con "me da igual", se asigna el profesional disponible que deja menos huecos sueltos en su día.
4. La duración de una cita combinada es la suma de servicios y márgenes, en el orden configurado.
5. Cancelar libera el hueco al instante y, en Fase 2, dispara la lista de espera.
6. Horas en UTC en base de datos; se muestran en la zona horaria del salón.
7. Un cliente se identifica por salón (no existe perfil global en Fase 1).

## 4. Fuera de alcance de la Fase 1
Pagos, SMS/WhatsApp, lista de espera, informes, marketplace, reseñas, TPV y facturación, multi-sucursal. La app móvil del salón es la Fase 1b, justo después.

## 5. Normativa: estado verificado
- **Accesibilidad:** la Ley 11/2023 aplica desde el 28 de junio de 2025. Las microempresas que prestan servicios están exentas, pero se adopta WCAG 2.2 AA igualmente como ventaja de producto.
- **Verifactu:** el RDL 15/2025 fijó 1 de enero de 2027 (Impuesto sobre Sociedades) y 1 de julio de 2027 (resto). Hay información posterior de un nuevo aplazamiento; **verificar en BOE/AEAT** antes de diseñar RF-74. No afecta a la Fase 1.
- **Seguridad:** OWASP ASVS 5.0.0 publicado en mayo de 2025.

## 6. Checklist de pruebas manuales (Fase 1)
- [ ] Alta y asistente completo en móvil en menos de 10 minutos.
- [ ] Reserva pública en Android (Chrome) e iOS (Safari), con servicio simple, combinado y por fases.
- [ ] Doble reserva simultánea del mismo hueco: una falla con mensaje claro.
- [ ] Cancelar y cambiar desde el enlace del email; enlace caducado rechazado.
- [ ] Acceso cruzado entre dos salones bloqueado en API y en interfaz.
- [ ] Modo silla y aviso de retraso con una mano.
- [ ] Reserva completa solo con teclado y con lector de pantalla.
- [ ] Castellano/catalán en web, emails y .ics.
- [ ] Cambio de hora de marzo y octubre.
- [ ] Exportación completa e importación de un CSV de prueba.
- [ ] Agenda del día sin conexión.
