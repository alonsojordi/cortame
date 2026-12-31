# 0052 · CodeQL, auditoría de dependencias y SBOM

Estado: aceptada · Fecha: 2026-12-30 · Requisitos: RNF-32, RNF-33, RNF-34

## Contexto
Desde que el repositorio es público (2026-12-06), las herramientas de seguridad de GitHub son gratis. El requisito RNF-32 pedía análisis estático (CodeQL) y RNF-34 un SBOM por versión; no existían. Dependabot, el escaneo de secretos y la CSP ya estaban.

## Decisiones
1. **CodeQL** (`.github/workflows/codeql.yml`): JavaScript/TypeScript y los propios workflows (`actions`), con la suite `security-and-quality`. Corre en cada PR que toca algo más que documentación, al fusionar en `main` y cada lunes. Resultados en Security → Code scanning. Fuente: https://docs.github.com/code-security/code-scanning
2. **Auditoría** (`.github/workflows/dependencias.yml`): `pnpm audit --audit-level high` cuando cambia un `package.json` o el lockfile y cada lunes. Va aparte de `ci.yml` para que un aviso nuevo en un paquete ajeno no bloquee un PR que no lo toca. Solo falla con gravedad alta o crítica. Fuente: https://pnpm.io/cli/audit
3. **SBOM** (`.github/workflows/sbom.yml`): al crear una etiqueta `vX.Y.Z`, descarga el SBOM SPDX de la API del grafo de dependencias de GitHub y lo adjunta a la release. Sin dependencias nuevas. Fuente: https://docs.github.com/rest/dependency-graph/sboms
4. Ninguno se añade como comprobación obligatoria del ruleset hasta ver una semana de resultados, para no bloquear fusiones por falsos positivos.

## Consecuencias
- Los avisos de CodeQL pueden tardar en estar al día con el código; hay que revisarlos de vez en cuando.
- El SBOM refleja el grafo que GitHub ve (el lockfile), no lo que se empaqueta en Vercel.
- Pendiente de Jordi: en Settings → Code security, activar «Code scanning» con configuración avanzada si GitHub lo pide (los workflows ya están). No requiere pago en repositorios públicos.
