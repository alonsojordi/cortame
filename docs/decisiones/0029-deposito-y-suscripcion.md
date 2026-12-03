# ADR 0029 · Depósito inteligente (RF-71) y suscripción del salón (RF-70): propuesta

Fecha: 2026-12-02 · Estado: **propuesta, pendiente de decisión de Jordi** · Relacionada: ADR 0009, docs/06 · Requisitos: RF-70, RF-71 · Sin código ni migraciones.

## Por qué es una propuesta
El MVP no cobra nada. Cobrar exige decisiones que no son de código: forma jurídica, cuenta de Stripe, condiciones y facturación. Este documento compara opciones y recomienda, con fuentes oficiales. **Lo que no he podido confirmar en una fuente oficial va marcado «por verificar»** y no debe darse por cierto; antes de cobrar, que lo revise una persona con formación jurídica y fiscal.

## 1. Depósito para quien ya ha faltado (RF-71)
Idea: pedir una señal solo a clientes con ausencias previas (la ficha ya las cuenta, ADR 0021) o en servicios largos. Cortame no debe retener dinero ajeno.

### Opción A · Pago directo al salón con su propia cuenta de Stripe conectada
El cliente paga con tarjeta y el dinero va a la cuenta del salón (cargo directo, *direct charge*). Cortame no lo toca.
- **Cómo funciona.** Un cargo directo es un pago hecho directamente a la cuenta conectada; los fondos van al saldo de esa cuenta y se liquidan en su país. Los reembolsos se descuentan del saldo de la cuenta conectada, y también las disputas ([Stripe, Connect charges](https://docs.stripe.com/connect/charges)).
- **Licencia.** Stripe afirma que, con Connect, la plataforma no necesita licencia de entidad de pago ni ser agente PSD2 (solo EEE), porque los servicios regulados los presta Stripe con su licencia ([Stripe, Connect y PSD2](https://stripe.com/guides/frequently-asked-questions-about-stripe-connect-and-psd2), actualizada 2024). Lo contrario sería recibir el dinero y repartirlo: la guía de Stripe sobre PSD2 recuerda que «la mayoría de las interpretaciones» lo consideran actividad regulada y que reguladores europeos ven cada vez más difícil acogerse a la exención de agente comercial del art. 3(b) de la Directiva (UE) 2015/2366 ([guía](https://stripe.com/guides/how-psd2-impacts-marketplaces-and-platforms), 2021). Es la posición de Stripe, no asesoramiento legal: **por verificar con un jurista**.
- **Costes por transacción** (tarifa pública de Stripe en España, [precios](https://stripe.com/en-es/pricing)): tarjetas EEE estándar 1,5 % + 0,25 €; premium 2,8 % + 0,25 €; Reino Unido 2,5 % + 0,25 €; internacionales 3,15 % + 0,25 €. Disputa recibida: 20 € por disputa. En cargos directos, los costes de Stripe, reembolsos y contracargos los asume la cuenta conectada (el salón) ([precios de Connect](https://stripe.com/en-es/connect/pricing)). Cortame puede cobrar una comisión propia (*application fee*) o no cobrar nada.
- **Cuota de plataforma.** Connect ofrece dos modelos: «Stripe gestiona los precios» (sin coste para la plataforma) o «tú gestionas los precios» (2 € por cuenta activa al mes y 0,25 % + 0,10 € por payout) ([precios de Connect](https://stripe.com/en-es/connect/pricing)). Para este caso basta el primero.
- **Obligaciones.** Cada salón crea y verifica su cuenta de Stripe (identidad, IBAN); sus condiciones y su política de cancelación son suyas. Cortame debe explicar el depósito antes de reservar y registrar que el cliente lo aceptó (RGPD art. 13).
- **Devoluciones y disputas.** Las gestiona el salón desde su cuenta; Cortame ofrece el botón «Devolver depósito» que llama a la API.
- **Riesgo para Cortame.** Bajo (no custodia dinero), pero hay que **verificar** el encaje legal con un jurista. El riesgo operativo (cliente que discute el cargo, salón sin saldo para devolver) lo carga el salón; hay que decirlo en el contrato.
- **Desarrollo.** Alto: Connect Standard con OAuth/alta guiada, pago en la reserva con Stripe.js (**cuidado: Stripe.js se carga desde Stripe, y hoy la web no carga nada de terceros en el navegador; habría que cambiar la CSP y la regla del CLAUDE.md, o usar una página de pago alojada por Stripe**), webhooks idempotentes, estados de pago en la cita, reembolsos, informes y tests con el modo de pruebas de Stripe. Es una iteración entera.

### Opción B · Sin pagos en la plataforma: política de cancelación visible
Ya existe el texto de política de cancelación visible antes de reservar (RF-3C, ADR 0020). Se refuerza con: aviso en el correo de confirmación, lista de «clientes con ausencias» en la ficha (ADR 0021) y, si el salón quiere, pedir confirmación activa (RF-40 a RF-43, prompt 4) a quien ya ha faltado.
- **Costes:** cero por transacción. **Obligaciones:** ninguna nueva. **Devoluciones:** no hay. **Riesgo para Cortame:** nulo. **Desarrollo:** bajo, y ya casi hecho.
- **Límite:** no hay incentivo económico; el salón cobra la señal por su cuenta (Bizum, transferencia, datáfono) si quiere.

### Comparación
| | A · Stripe directo | B · Política visible |
| --- | --- | --- |
| Coste por reserva | desde 1,5 % + 0,25 € (lo paga el salón) | 0 |
| Efecto contra ausencias | alto | medio (con recordatorios) |
| Riesgo para Cortame | bajo, **por verificar** | nulo |
| Trabajo | una iteración grande, y decidir sobre scripts de terceros | casi hecho |
| Decisiones de Jordi | cuenta de Stripe, condiciones, comisión | ninguna |

**Recomendación: B ahora, A solo si los pilotos piden señal.** Los recordatorios con confirmación de un toque (prompt 4) atacan las ausencias sin tocar dinero; así se evita el trabajo y el riesgo legal hasta tener datos reales. Si algún salón la pide, A con cargos directos y sin comisión de Cortame.

## 2. Suscripción del salón (RF-70)
Cuota mensual con Stripe Billing.
- **Coste de Stripe Billing** ([precios](https://stripe.com/en-es/pricing)): 0,7 % del volumen facturado con Billing (pago por uso) o desde 500 €/mes con contrato anual. Hay que **verificar** cuál se aplica a una cuota fija de pocos euros y si compensa; el coste de procesar el pago de tarjeta (1,5 % + 0,25 € para tarjetas EEE) se suma. Alternativa más barata de arrancar: cobro por transferencia o domiciliación SEPA (0,35 € por cobro) con facturas manuales hasta tener volumen.
- **Antes de cobrar** (todo **por verificar** en la AEAT y la Seguridad Social, no he podido confirmarlo con fuente oficial en esta sesión): alta de Jordi como autónomo o constitución de una sociedad, alta en el censo de empresarios, IVA aplicable a servicios de software (hoy 21 % con carácter general; por verificar), emisión de factura por cada cuota y datos fiscales de cada salón.
- **Verifactu.** Según la Agencia Tributaria, los obligados tributarios deberán tener adaptados sus sistemas informáticos de facturación **antes del 6 de octubre de 2028**, tras la modificación del Real Decreto-ley 43/2026, de 24 de noviembre; el periodo anterior es de pruebas ([nota informativa AEAT, actualizada el 25/11/2026](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/nota-informativa-ampliacion-plazo-adaptacion-facturacion.html)). Las fechas de 1 de enero y 1 de julio de 2027 de una nota de diciembre de 2025 ya no están vigentes. **No he podido leer el texto del RDL 43/2026 en el BOE**: la AEAT no lo enlaza; conviene confirmarlo allí y el plazo para quien produce o comercializa el software no consta en esas páginas.
- **¿Afecta a Cortame?** Sí si Cortame *produce* el programa con el que se emiten facturas. La AEAT exige al productor una declaración responsable por cada versión del sistema, sin registro previo; sanciones de hasta 150.000 € por ejercicio por fabricar o comercializar sistemas que no cumplan y 1.000 € por sistema comercializado sin certificar ([AEAT, preguntas frecuentes: declaración responsable](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/certificacion-sistemas-informaticos-declaracion-responsable.html)).
- **Recomendación: no emitir facturas desde Cortame.** Si las facturas de la cuota las emite Jordi con un programa de facturación ya adaptado a Verifactu (o su gestor), Cortame no es un sistema de facturación y se evita la declaración responsable. Stripe Billing genera facturas, pero **por verificar** si cuenta como SIF adaptado.

## 3. Decisiones que debe tomar Jordi
1. **¿Depósito ahora?** Recomiendo **no** (opción B) y revisar tras los pilotos.
2. **Si algún día A:** ¿Cortame cobra comisión o no? Recomiendo no (sin comisión, sin riesgo de calificarse como intermediario de pagos).
3. **¿Cuándo empezar a cobrar la cuota?** Recomiendo cobrar a partir de los pilotos y no antes de tener alta fiscal y asesor.
4. **¿Autónomo o sociedad?** Decisión suya con un gestor; condiciona IVA, facturas y responsabilidad.
5. **¿Cómo cobrar la cuota los primeros meses?** Recomiendo transferencia o SEPA con facturas del programa de su gestor, y Stripe Billing cuando haya volumen.
6. **¿Quién emite las facturas?** Recomiendo que no sea Cortame (evita Verifactu como productor).
7. **Revisión jurídica** de los puntos «por verificar» antes de cobrar (PSD2/ley española de servicios de pago, consumidores, fiscalidad).

## Consecuencias
- No se escribe código ni migraciones. Si se aprueba A, se abrirá un ADR de implementación (CSP y Stripe.js, webhooks, estados de pago).
- `docs/06` recoge lo que requiere cuentas o decisiones de Jordi.
