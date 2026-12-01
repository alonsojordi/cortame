/**
 * Cabeceras de seguridad (RNF-21, RNF-24). Referencias:
 * - Guía oficial de CSP de Next.js (nonce generado en proxy.ts).
 * - OWASP Secure Headers Project.
 */

export interface HeaderEntry {
  key: string;
  value: string;
}

export function staticSecurityHeaders(): HeaderEntry[] {
  return [
    // Dos años e includeSubDomains. Solo tiene efecto en HTTPS.
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Ninguna API sensible del navegador hace falta en la iteración 0.
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    // Respaldo para navegadores antiguos; frame-ancestors 'none' en la CSP es lo principal.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}

/** Nonce de 128 bits, distinto en cada petición. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * CSP estricta: solo recursos propios, scripts con nonce y 'strict-dynamic'.
 * En desarrollo React necesita 'unsafe-eval' (lo indica la documentación de Next.js).
 */
export function contentSecurityPolicy(nonce: string, isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    // El service worker de los avisos (RF-44) y el manifiesto de la app instalable. Con
    // 'strict-dynamic' en script-src, 'self' no basta para registrar el worker.
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}
