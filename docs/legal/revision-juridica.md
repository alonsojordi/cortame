# Lo que debe revisar una persona con formación jurídica

Versión del 1 de diciembre de 2026 · RF-61 · ADR 0018

Los textos de `packages/i18n/src/legal/` (castellano y catalán), la página de privacidad de cada salón (`privacy.*` en `packages/i18n/messages/`) y el registro de tratamientos (`registro-de-tratamientos.md`) son un **borrador técnico**. Se han escrito citando las normas oficiales, pero no los ha revisado nadie con formación jurídica. Las páginas lo dicen arriba ("Borrador pendiente de revisión jurídica").

## 1. Datos que tiene que completar Jordi

Buscar `[COMPLETAR` en `packages/i18n/src/legal/es.ts`, `ca.ts` y en `registro-de-tratamientos.md`:

- Nombre o razón social, NIF, domicilio y email de contacto (LSSI-CE art. 10.1.a y e; RGPD art. 13.1.a).
- Inscripción en el Registro Mercantil si es una sociedad (LSSI-CE art. 10.1.b). Depende de la constitución legal pendiente (`docs/01-producto.md`).
- Precio del servicio para los salones (LSSI-CE art. 10.1.f).

## 2. Decisiones jurídicas

1. **Papeles.** Confirmar que Cortame es encargado de los datos de los clientes y responsable de los de las cuentas (RGPD art. 4.7, 4.8 y 28), y si los datos de los profesionales (nombre, horarios, ausencias) los trata Cortame por cuenta del salón.
2. **Contrato de encargo.** Revisar que el texto cubre todo el art. 28.3 (letras a a h) y valorar si conviene usar las cláusulas contractuales tipo de la Comisión entre responsables y encargados (Decisión de Ejecución (UE) 2021/915, art. 28.7 RGPD) o el modelo de las directrices de la AEPD. Validar la aceptación con una casilla al crear el salón (art. 28.9: por escrito, también en formato electrónico).
3. **Plazos propios del contrato:** aviso de brechas al salón en 48 h (cláusula 8), aviso de nuevos subencargados con 30 días (cláusula 6) y borrado a los 30 días de la baja (cláusula 10).
4. **Conservación de 24 meses** sin citas (art. 5.1.e). ¿Es razonable para una peluquería? ¿Hay alguna obligación legal que pida más (por ejemplo, si el salón emite facturas desde Cortame en el futuro)? RNF-55 prevé que el salón pueda elegir el plazo.
5. **Base jurídica de la seguridad** (contador por IP con HMAC): interés legítimo del art. 6.1.f. ¿Hace falta una ponderación escrita?
6. **Cookies.** Confirmar que las dos cookies de Supabase, solo de sesión por defecto, son exentas según el art. 22.2 LSSI-CE y la Guía de cookies de la AEPD (2024, §1: "Cookies de autenticación o identificación de usuario (únicamente de sesión)"), y que no hace falta banner. Validar también la casilla «Recordarme en este dispositivo» como consentimiento para la sesión persistente de 400 días (cookie `cortame_recordar`): empieza sin marcar, explica qué guarda con enlace a la política, y se retira al cerrar la sesión.
7. **Transferencias internacionales.** Verificar en los DPA vigentes de Supabase y Resend el mecanismo exacto (cláusulas tipo, Marco de Privacidad de Datos) y si los textos lo describen bien.
8. **Vercel.** Su DPA solo cubre los planes Pro y Enterprise (https://vercel.com/legal/dpa, §1). Con el plan Hobby actual no hay contrato de encargo con Vercel. **No tratar datos reales hasta resolverlo** (también anotado en `docs/06-limitaciones-y-mejoras.md`).
9. **Accesibilidad.** Confirmar si a Cortame le aplica la Ley 11/2023 (transposición de la Directiva (UE) 2019/882). La directiva excluye a las microempresas que prestan servicios (considerando 70). Revisar el plazo de respuesta de 20 días hábiles de la declaración.
10. **Delegado de protección de datos.** Confirmar que no es obligatorio (RGPD art. 37, LOPDGDD art. 34).
11. **Evaluación de impacto.** Confirmar que no hace falta EIPD (art. 35 y la lista de la AEPD).
12. **Menores.** Las clientas y clientes de un salón pueden ser menores. ¿Debe la información de la reserva decir algo (LOPDGDD art. 7, consentimiento a partir de 14 años; aquí la base es el contrato, no el consentimiento)?
13. **Aviso legal:** jurisdicción y ley aplicable, y si hacen falta condiciones generales de contratación para los salones (Ley 7/1998), que aún no existen.
14. **Información de la reserva por capas** (LOPDGDD art. 11.2): comprobar que la primera capa junto a la casilla contiene lo mínimo (responsable, finalidad, derechos) y que la segunda capa del salón cubre todo el art. 13.

## 3. Pendiente técnico relacionado

- Baja del salón desde el panel con exportación previa (RF-65) y borrado de un cliente a petición (RF-60). Hasta entonces, por email.
- Programar `app.purge_inactive_clients()` también en producción.
- Procedimiento escrito de gestión de brechas (RNF-43).
- `@supabase/ssr` crea las cookies de sesión sin `HttpOnly` por defecto. RNF-03 lo pide: conviene revisarlo en una tarea de seguridad aparte.
