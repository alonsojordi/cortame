import { describe, expect, it } from "vitest";
import { buildRobots } from "./robots";
import { buildSitemap } from "./sitemap";

const siteUrl = "https://cortame.test";

describe("robots.txt", () => {
  it("en la web de pruebas bloquea todo y no anuncia sitemap", () => {
    expect(buildRobots({ testMode: true, siteUrl })).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
  });

  it("en producción bloquea las zonas privadas, también con prefijo de idioma", () => {
    const robots = buildRobots({ testMode: false, siteUrl });
    const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    const disallow = rules?.disallow as string[];
    for (const path of ["/panel", "/admin", "/cita", "/auth", "/ca/panel", "/ca/cita"]) {
      expect(disallow).toContain(path);
    }
    expect(disallow).not.toContain("/");
    expect(robots.sitemap).toBe("https://cortame.test/sitemap.xml");
  });
});

describe("sin dirección del sitio", () => {
  it("robots.txt no anuncia sitemap y sitemap.xml va vacío, sin fallar", () => {
    expect(buildRobots({ testMode: false, siteUrl: null }).sitemap).toBeUndefined();
    expect(buildSitemap({ testMode: false, siteUrl: null, salonSlugs: ["toni"] })).toEqual([]);
  });
});

describe("sitemap.xml", () => {
  it("lista la portada, el listado y solo los salones que recibe", () => {
    const urls = buildSitemap({ testMode: false, siteUrl, salonSlugs: ["toni", "mar-y-sol"] }).map(
      (entry) => entry.url,
    );
    expect(urls).toEqual([
      "https://cortame.test/",
      "https://cortame.test/peluquerias",
      "https://cortame.test/s/toni",
      "https://cortame.test/s/mar-y-sol",
    ]);
  });

  it("va vacío en la web de pruebas", () => {
    expect(buildSitemap({ testMode: true, siteUrl, salonSlugs: ["toni"] })).toEqual([]);
  });
});
