import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, createNonce, staticSecurityHeaders } from "./headers";

describe("createNonce", () => {
  it("genera nonces de 128 bits distintos en cada llamada", () => {
    const a = createNonce();
    const b = createNonce();
    expect(a).not.toBe(b);
    expect(Buffer.from(a, "base64")).toHaveLength(16);
  });
});

describe("contentSecurityPolicy", () => {
  const prod = contentSecurityPolicy("abc", false);

  it("bloquea framing, objetos y scripts sin nonce", () => {
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("object-src 'none'");
    expect(prod).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(prod).not.toContain("unsafe-inline");
    expect(prod).not.toContain("unsafe-eval");
  });

  it("solo permite fuentes propias (RNF-24)", () => {
    expect(prod).toContain("font-src 'self'");
    expect(prod).toContain("worker-src 'self'");
    expect(prod).toContain("manifest-src 'self'");
    expect(prod).not.toMatch(/https?:\/\//);
  });

  it("solo añade unsafe-eval en desarrollo", () => {
    expect(contentSecurityPolicy("abc", true)).toContain("'unsafe-eval'");
  });
});

describe("staticSecurityHeaders", () => {
  it("incluye las cabeceras de RNF-21", () => {
    const keys = staticSecurityHeaders().map((h) => h.key);
    for (const key of [
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]) {
      expect(keys).toContain(key);
    }
  });
});
