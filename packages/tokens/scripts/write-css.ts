// Genera tokens.css a partir de los tokens. Ejecutar con `pnpm --filter @cortame/tokens build:css`.
// Es un archivo estático (no un <style> en línea) para que la CSP con nonce no lo bloquee
// en las navegaciones del lado del cliente.
import { writeFileSync } from "node:fs";
import { cssVariables } from "../src/css.ts";

const header = "/* Generado por packages/tokens/scripts/write-css.ts. No editar a mano. */\n";
writeFileSync(new URL("../tokens.css", import.meta.url), header + cssVariables());
