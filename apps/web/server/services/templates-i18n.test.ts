import { PHASE_KINDS, SALON_KINDS, SERVICE_TEMPLATES } from "@cortame/core";
import { LOCALES, loadMessages } from "@cortame/i18n";
import { describe, expect, it } from "vitest";

// Las plantillas (RF-03) guardan nombres traducidos: cada clave debe existir en todos los idiomas.
describe("plantillas de servicios en i18n", () => {
  it.each(LOCALES)("%s tiene nombre y categoría para cada plantilla", async (locale) => {
    const messages = await loadMessages(locale);
    for (const kind of SALON_KINDS) {
      expect(messages.services.kinds[kind]).toBeTruthy();
      for (const template of SERVICE_TEMPLATES[kind]) {
        expect(messages.templates.services[template.key]).toBeTruthy();
        expect(messages.templates.categories[template.category]).toBeTruthy();
      }
    }
    for (const kind of PHASE_KINDS) {
      expect(messages.serviceForm.kinds[kind]).toBeTruthy();
    }
  });
});
