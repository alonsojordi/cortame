# Pruebas de usabilidad con personas

Guía para probar Cortame con 3 a 5 personas reales. Sigue el método de Nielsen Norman Group: con cinco personas se encuentran la mayoría de los problemas de uso, y es mejor repetir una prueba pequeña después de arreglar que hacer una grande ([Why You Only Need to Test with 5 Users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/)).

## Antes de empezar

- **Quién**: 3 a 5 personas por grupo. Grupo A: clientes de peluquería (cualquier edad, mejor sin conocer la app). Grupo B: gente que lleve o trabaje en una peluquería o barbería.
- **Dónde**: el móvil de la persona, en la web de pruebas (`https://cortame-test.vercel.app`). Los salones demo y la cuenta de prueba (usuario `test`, contraseña `test`) no tienen datos reales.
- **Cuánto**: 20 minutos por persona. Se puede hacer en persona o por videollamada con la pantalla compartida.
- **Qué se prueba**: la app, no a la persona. Díselo: «si algo no se entiende, el fallo es nuestro».

## Cómo dirigir la sesión

1. Explica en una frase qué es Cortame y que puede hablar en voz alta mientras usa la app.
2. Da la tarea escrita, **sin decir dónde pulsar** ni qué palabras usar.
3. Cállate y observa. Si se atasca, espera unos segundos antes de ayudar; apunta dónde y cuánto tiempo.
4. No expliques ni defiendas la app durante la prueba. Al final sí.
5. Pide permiso para anotar. No grabes voz ni pantalla sin su consentimiento escrito y no apuntes su nombre: usa «P1, P2…» (RGPD).

## Tareas

### Grupo A: cliente
1. «Necesitas cortarte el pelo el sábado por la mañana. Reserva una cita en la barbería Toni.» *(éxito: llega a la confirmación)*
2. «Busca una peluquería de tu ciudad y reserva la primera hora libre que haya hoy o mañana.» *(éxito: usa la vista rápida de huecos o el buscador)*
3. «Te ha surgido un imprevisto: cancela la cita que acabas de reservar.» *(éxito: encuentra el enlace del correo o de la confirmación)*

### Grupo B: peluquería
4. «Acabas de abrir tu barbería. Entra con la cuenta de prueba y deja el salón listo para recibir reservas.» *(éxito: añade un servicio y un profesional siguiendo los primeros pasos)*
5. «Un cliente llama por teléfono para pedir hora el viernes. Apúntale la cita.» *(éxito: crea la cita desde la agenda)*
6. «Quieres que tus clientes reserven solos. Consigue el enlace para ponerlo en tu Instagram.» *(éxito: copia el enlace de reservas)*

## Hoja de observación (una por persona y tarea)

| Campo | Qué apuntar |
|---|---|
| Persona y tarea | P1, tarea 2 |
| ¿Lo logró sin ayuda? | Sí / Con ayuda / No |
| Tiempo | En segundos, aproximado |
| Dónde dudó o se equivocó | Pantalla y botón o texto concreto |
| Lo que dijo en voz alta | Frases textuales |
| Qué esperaba que pasara | Lo que creía que haría ese botón |
| Gravedad | 0 sin problema · 1 molestia · 2 le costó mucho · 3 no pudo seguir |

Preguntas finales, de la más abierta a la más concreta:
- ¿Qué fue lo más fácil y lo más difícil?
- ¿Hubo algo que no entendiste o que no esperabas?
- Del 1 (muy difícil) al 7 (muy fácil), ¿qué tan fácil te pareció? (pregunta SEQ de una tarea; compara entre sesiones, no entre personas.)

## Después de las sesiones

1. Junta las hojas y cuenta cuántas personas tuvieron el mismo problema.
2. Ordena: primero lo que impidió terminar (gravedad 3), luego lo que lo hizo muy difícil (2) y lo que se repite en 2 o más personas.
3. Convierte cada problema en una mejora pequeña (un PR) y apúntala en el hilo del proyecto.
4. Cuando esté arreglado, repite la tarea con 3 personas nuevas.

## Cuando no hay personas a mano

Haz tú mismo las tareas con el móvil y el reloj, contando los toques y los segundos. No sustituye a una persona real, pero encuentra los fallos evidentes.
