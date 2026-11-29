# 01 · Producto — Cortame

Estado: borrador v0.2 · 2026-11-28 · Hipótesis a validar con salones reales.

## 1. Problema
- El cliente no puede ver huecos ni reservar sin llamar o escribir por WhatsApp.
- El salón pierde citas por no-shows, interrupciones durante el servicio y agendas en papel/WhatsApp.
- Las soluciones existentes (Booksy, Fresha, Treatwell) combinan software y marketplace con cuotas y/o comisiones; parte de los salones pequeños percibe que pagan por clientes que ya eran suyos.

## 2. Usuarios
| Usuario | Descripción | Necesidad principal |
|---|---|---|
| **Responsable del salón** | Peluquería o barbería de 1-5 personas, poco tiempo, móvil como herramienta principal | Agenda fiable, menos llamadas, menos no-shows |
| **Profesional del equipo** | Peluquero/a con su propia agenda | Ver sus citas del día, bloquear ausencias |
| **Cliente final** | Cualquier persona con móvil | Reservar en menos de 1 minuto, sin crear cuenta |

## 3. Propuesta de valor
Agenda online lista en 5 minutos, con enlace/QR de reserva propio, recordatorios automáticos y **cero comisión sobre tus propios clientes**.

### Premisa: sencilla para todas las partes
Cortame tiene que ser muy fácil de usar para quien lleva el salón, para cada profesional y para cada cliente. Cuanto más sencilla sea, más gente la usará. Es la premisa que decide cuando dos opciones chocan. En la práctica:
- **Una tarea, una pantalla.** Cada pantalla sirve para una sola cosa y deja claro cuál es el siguiente paso.
- **Pocas preguntas.** Solo se pide lo que hace falta ahora. El resto lleva un valor por defecto razonable y se puede cambiar después.
- **Nada que aprender.** Las palabras son las del oficio y del día a día, sin jerga técnica. Si algo necesita un manual, hay que rediseñarlo.
- **Errores que ayudan.** Cada error dice qué pasa y cómo arreglarlo, y nunca se pierde lo escrito.
- **Menos es más.** Una función nueva tiene que ganarse su sitio. Si complica las tareas frecuentes, se deja para un ajuste avanzado o no se hace.

## 4. Diferenciación
1. Sin comisión sobre clientes propios; cuota plana baja.
2. Sin permanencia: exportación completa de datos en cualquier momento e importación desde otras agendas.
3. Pensada para trabajar con las manos ocupadas: modo silla y aviso de retraso con un toque.
4. Anti no-show sin castigar a todos: confirmación activa y depósito solo a reincidentes.
5. Configuración en minutos con plantillas por tipo de salón.
6. Castellano y catalán nativos.
7. Seguridad verificable (OWASP ASVS 5.0 nivel 2) y RGPD desde el diseño.
8. Identidad visual propia basada en el oficio (ver `05-diseno.md`).

Detalle completo en `02-requisitos.md`, sección 0.

## 5. Alcance por fases
| Fase | Contenido |
|---|---|
| **1 · MVP (este documento)** | Agenda del salón + página pública de reserva + recordatorios por email |
| 2 | Depósitos y pagos (Stripe), lista de espera, informes básicos, SMS/WhatsApp |
| 3 | Marketplace (búsqueda por ciudad, reseñas, huecos de última hora), comisión solo sobre clientes nuevos captados |
| Fuera de alcance | TPV, facturación, nóminas, inventario, multi-sucursal |

## 6. Modelo de negocio (hipótesis)
- Suscripción plana por salón. Precio a validar con entrevistas (rango de partida: 9-19 €/mes).
- Sin comisión sobre clientes propios. Comisión solo en fase 3 sobre clientes nuevos del marketplace.
- Plan gratuito limitado para validar adopción (a decidir tras entrevistas).

## 7. Criterios de éxito del MVP
- Un salón completa la configuración inicial en ≤ 10 minutos.
- Un cliente completa una reserva en ≤ 60 segundos desde el móvil.
- 3 salones piloto usando la agenda de forma real durante 4 semanas.
- Reducción de no-shows percibida por los salones piloto (medida por entrevista).

## 8. Supuestos y riesgos
- **Lo difícil es vender, no programar.** Requiere visitas presenciales a salones.
- **Coste de cambio:** los salones tienen su agenda actual; hará falta importación sencilla (CSV) en fase 2.
- **RGPD:** el salón es responsable del tratamiento; nosotros, encargado. Requiere contrato de encargo y política de privacidad.
- **Facturación (Verifactu):** el RDL 15/2025 fijó 2027, pero hay noticias de un aplazamiento posterior; verificar en BOE/AEAT. No afecta al MVP porque no se factura desde la app.
- **Constitución legal** (autónomo o sociedad): pendiente; condiciona el tipo de cuenta de Google Play.

## 9. Preguntas abiertas
1. Nombre comercial y dominio.
2. Zona piloto concreta y primeros 5-10 salones a entrevistar.
3. Constitución legal.
4. Precio de la suscripción tras entrevistas.
