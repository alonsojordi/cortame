# ADR 0007 · MFA de propietarios aplazable

Fecha: 2026-11-29 · Estado: aceptada, actualizada por el ADR 0010 · Cambia: RNF-01 (ADR 0002)

## Contexto
Hasta ahora, la verificación en dos pasos (MFA, TOTP) era obligatoria para entrar al panel en cuanto alguien creaba un salón. Jordi quiere que la gente pruebe Cortame sin que la MFA le cause problemas. Lo pide la premisa de sencillez (`01-producto.md` §3): instalar una app de autenticación es un paso que muchas personas no esperan al probar algo.

## Decisión
- **Se puede aplazar.** La pantalla de activación tiene el botón "Configurar más tarde", que lleva al panel. Mientras no se active, el panel muestra un recordatorio con el enlace "Activar ahora". No bloquea nada.
- **Una vez activada, es obligatoria.** Quien tiene un factor TOTP verificado debe pasar el código en cada sesión (`aal2`) para entrar al panel y para escribir en su salón. No se puede volver a aplazar.
- **La base de datos aplica la misma regla.** `app.is_aal2()` pasa a ser `app.owner_mfa_ok()`: es verdadera si la sesión está en `aal2` o si la persona no tiene ningún factor verificado. Es el patrón que documenta Supabase para exigir MFA solo a quien la ha activado ([Enforce rules for MFA logins](https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins)). Las políticas RLS no cambian: guardan la función por su OID y siguen usándola tras el cambio de nombre.
- **La administración de la plataforma (ADR 0006) sigue exigiendo la MFA.** `/admin` no se abre sin un factor activado y verificado en la sesión.

## Riesgo aceptado
Mientras un propietario no active la MFA, su cuenta queda protegida solo por el acceso a su correo (enlace mágico). Quien se haga con ese correo puede gestionar el salón. Se acepta en esta fase de pruebas, porque:
- el recordatorio aparece en cada visita al panel;
- todavía no hay datos de clientes reales (la agenda y las reservas llegan en las siguientes iteraciones).

Antes de abrir las reservas al público, hay que revisar esta decisión. Por ejemplo, se puede volver a hacer obligatoria la MFA cuando el salón tenga su primera cita o su primer cliente.

**Revisada en el ADR 0010:** fuera del modo prueba, la MFA es obligatoria desde la primera cita del salón.

## Alternativas descartadas
- **Recordar el aplazamiento en una cookie y volver a pedirla.** Repetiría la misma pantalla en cada acceso y sería más molesto, sin proteger más.
- **Quitar la MFA.** Es un requisito de seguridad (ASVS 5.0 nivel 2) para cuentas con datos de terceros. Se mantiene disponible y recomendada.

## Consecuencias
- Migración `20261129050000_owner_mfa_optional.sql`. Tests pgTAP para las dos situaciones: con la MFA activada y sesión `aal1`, no se escribe; sin activarla, sí.
- e2e: aplazar, usar el salón, ver el recordatorio y activarla después. Y que `/admin` la sigue exigiendo.
