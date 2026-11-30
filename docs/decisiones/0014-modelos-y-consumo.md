# ADR 0014 · Modelos y consumo de Claude Code

Fecha: 2026-11-30 · Estado: aceptada · Relacionada: ADR 0003

## Contexto
Jordi quiere que Claude Code gaste menos en este proyecto sin perder calidad. Hasta ahora no había configuración en el repositorio, así que cada sesión usaba el modelo y el esfuerzo por defecto de la cuenta para todo, también para tareas mecánicas como lanzar el lint o los tests.

El número 0011 que se pidió ya estaba ocupado ("idioma por defecto y navegación"), y el 0013 lo usa el PR del buscador de clientes. Por eso este ADR es el 0014.

Fuentes oficiales:
- [Configuración de modelos](https://code.claude.com/docs/en/model-config)
- [Gestionar costes](https://code.claude.com/docs/en/costs)
- [Subagentes](https://code.claude.com/docs/en/sub-agents)

## Decisión

### 1. Modelo y esfuerzo del proyecto (`.claude/settings.json`)
- **`"model": "opusplan"`.** Según la documentación, es un modo especial que "usa `opus` durante el modo plan y cambia a `sonnet` para la ejecución". El razonamiento difícil (arquitectura, plan) lo hace Opus, y escribir el código que sale del plan lo hace Sonnet, que según la guía de costes "maneja bien la mayoría de tareas de programación y cuesta menos que Opus".
- **`"effortLevel": "medium"`.** Valores válidos: `low`, `medium`, `high` y `xhigh`. El esfuerzo controla cuánto "piensa" el modelo antes de responder. `medium` reduce tokens de razonamiento en tareas normales.
- **Permisos.** Solo se permiten sin preguntar los comandos de comprobación del `CLAUDE.md`: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test`, `pnpm build` y `pnpm e2e`. Ninguno sube nada ni toca datos remotos. No se añaden permisos de edición, de git ni de red.
- Es un archivo compartido del repositorio: lo usa cualquiera que abra el proyecto con Claude Code. Cada persona puede cambiarlo para sí en `.claude/settings.local.json`, que no se sube.

### 2. Subagentes (`.claude/agents/`)
- **`verificador`** (Haiku, `effort: low`, sin Edit ni Write): ejecuta `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm db:test` y devuelve solo los fallos (comando, archivo, test y error). La guía de costes recomienda mandar a subagentes las operaciones con mucha salida, como los tests, porque esa salida se queda en el contexto del subagente y a la conversación principal solo llega el resumen. Haiku es el modelo más barato y basta para leer resultados de tests.
- **`revisor-seguridad`** (Opus, sin Edit ni Write): revisa RLS, funciones `security definer`, tokens, validación con Zod, datos personales en logs y el resto de reglas de seguridad del `CLAUDE.md`. Devuelve una lista corta por gravedad o "sin hallazgos". Solo se usa cuando el cambio toca `supabase/migrations/`, `supabase/functions/` o `apps/web/server/{auth,booking,manage,admin}/`. Ahí está el riesgo real, así que se paga Opus solo cuando hace falta.
- Ninguno de los dos tiene la herramienta `Agent`, así que no pueden lanzar otros subagentes.

### 3. Reglas en el `CLAUDE.md`
Una sección breve, "Modelos y consumo": planificar en modo plan, usar el verificador antes de terminar, pasar el revisor de seguridad en las rutas sensibles y no lanzar subagentes ni agentes en paralelo sin que Jordi lo pida. La guía de costes recomienda que el `CLAUDE.md` tenga menos de 200 líneas, porque se carga entero en cada conversación. Tiene unas 80.

## Qué se gana
- **La mayor parte del trabajo va con Sonnet.** Escribir código, editar y ejecutar es lo que más tokens gasta, y ahora lo hace un modelo más barato. Opus queda para planificar y para la revisión de seguridad.
- **Menos razonamiento sobrante** con el esfuerzo `medium`.
- **Menos contexto.** Las salidas largas de lint y tests ya no llenan la conversación principal. Cada mensaje siguiente cuesta menos, y hacen falta menos `/compact`.
- **La revisión de seguridad no se pierde ni se abarata.** Es justo la parte donde no se quiere ahorrar.

## Qué riesgo queda
- **Sonnet puede fallar donde Opus no**, en código complicado que no estaba en el plan. Se mitiga con el plan de Opus, la CI completa (que no cambia) y la revisión de Jordi en cada PR.
- **Si no se entra en modo plan, todo va con Sonnet.** La regla del `CLAUDE.md` lo pide, pero depende de que se cumpla.
- **Haiku puede resumir mal un fallo.** El verificador solo informa: la CI de GitHub sigue siendo quien decide si se puede fusionar, y nunca se relaja un test.
- **El revisor de seguridad tiene Bash** para poder ver el diff con `git diff`. Sus instrucciones le prohíben cualquier otro comando, pero Bash podría escribir archivos si el modelo se saltara la instrucción. Es un riesgo bajo: un comando fuera de la lista de permisos pide confirmación, salvo que la sesión esté en un modo de permisos automático.
- **`pnpm db:test` necesita la base de datos local** (Docker). En la nube de Claude Code no se puede arrancar, así que el verificador lo dirá aparte y pgTAP solo se comprueba en la CI.
- **Los alias cambian con el tiempo.** `opus`, `sonnet` y `haiku` apuntan siempre a la última versión de cada modelo, así que el coste y el comportamiento pueden cambiar sin tocar el repositorio.

## Cómo volver a Opus para una tarea concreta
- **Solo para esta sesión:** escribe `/model opus` en Claude Code. Al acabar, `/model opusplan` para volver. Si abres el selector con `/model` a secas, la tecla `s` lo aplica solo a esta sesión, y `Enter` lo guarda como predeterminado.
- **Más esfuerzo para una tarea:** `/effort high`.
- **Al arrancar:** `claude --model opus`.
- **Para siempre:** cambiar `"model"` en `.claude/settings.json` con un PR nuevo y actualizar este ADR.

## Consecuencias
- Cualquier sesión de Claude Code en este repositorio usa esta configuración, salvo que la persona la cambie para sí en `.claude/settings.local.json`.
- Si cambian los modelos o la forma de configurarlos, se revisa este ADR con la documentación oficial.
