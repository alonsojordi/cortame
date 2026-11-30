import { expect, test, type Browser, type Page } from "@playwright/test";
import { rest } from "./booking-helpers";
import { createOwnedSalon, expectNoA11yViolations, signIn } from "./helpers";

/**
 * Invitar a un profesional y quitarle el acceso (RF-06, ADR 0016). El correo de invitación
 * llega a Mailpit; el profesional entra con ese email y acepta desde su panel.
 */

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

async function waitForSubject(email: string, text: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    const body = (await response.json()) as { messages?: { Subject: string }[] };
    const found = body.messages?.find((m) => m.Subject.includes(text));
    if (found) return found.Subject;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("No ha llegado la invitación");
}

async function freshPage(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({
    ...(page.viewportSize() ? { viewport: page.viewportSize() } : {}),
    locale: "es-ES",
  });
  return context.newPage();
}

test.describe("invitar al equipo (RF-06)", () => {
  test("el dueño invita, el profesional acepta desde su panel y el dueño le quita el acceso", async ({
    page,
    browser,
  }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonName = `Barberia Equipo ${stamp}`;
    const salonId = await createOwnedSalon(page, `dueno-${stamp}@example.com`, salonName);
    const [marta] = await rest<{ id: string }[]>("staff", {
      method: "POST",
      body: { salon_id: salonId, name: "Marta" },
    });
    const staffPage = `/panel/salones/${salonId}/equipo/${marta?.id ?? ""}`;
    const invitee = `marta-${stamp}@example.com`;

    await page.goto(staffPage);
    const access = page.getByRole("region", { name: "Acceso a Cortame" });
    await expect(access).toContainText("Aún no entra con su propia cuenta");
    await expectNoA11yViolations(page);

    await access.getByLabel("Su email").fill("no-es-un-email");
    await access.getByRole("button", { name: "Invitar" }).click();
    await expect(access.getByRole("alert")).toHaveText("Revisa el email: parece que falta algo.");

    await access.getByLabel("Su email").fill(invitee.toUpperCase());
    await access.getByRole("button", { name: "Invitar" }).click();
    await expect(access.getByRole("status")).toHaveText("Invitación enviada.");
    await expect(access).toContainText(`Invitación enviada a ${invitee}.`);
    expect(await waitForSubject(invitee, "te invita a Cortame")).toContain(salonName);
    await expectNoA11yViolations(page);

    // Otra persona no ve la invitación de Marta.
    const stranger = await freshPage(browser, page);
    await signIn(stranger, `otra-${stamp}@example.com`);
    await expect(stranger.getByRole("region", { name: "Te han invitado" })).toHaveCount(0);

    // Marta entra con su email y acepta.
    const member = await freshPage(browser, page);
    await signIn(member, invitee);
    const invites = member.getByRole("region", { name: "Te han invitado" });
    await expect(invites).toContainText(`${salonName} te invita a su equipo como Marta.`);
    await expectNoA11yViolations(member);
    await invites.getByRole("button", { name: "Aceptar" }).click();
    await expect(member.getByRole("main").getByRole("status")).toHaveText(
      "Invitación aceptada. Ya formas parte del equipo.",
    );
    await expect(member.getByRole("link", { name: salonName })).toBeVisible();
    await expect(member.getByRole("region", { name: "Te han invitado" })).toHaveCount(0);

    // El dueño ve que entra con su cuenta y le quita el acceso.
    await page.goto(staffPage);
    await expect(access).toContainText("Entra con su propia cuenta y ve su agenda.");
    await access.getByRole("button", { name: "Quitar acceso" }).click();
    await expect(access.getByRole("status")).toHaveText(
      "Acceso quitado. Ya no puede entrar en el salón.",
    );
    await expect(access).toContainText("Aún no entra con su propia cuenta");

    await member.goto("/panel");
    await expect(member.getByRole("link", { name: salonName })).toHaveCount(0);
    await member.goto(`/panel/salones/${salonId}`);
    await expect(member.getByRole("heading", { level: 1, name: salonName })).toHaveCount(0);
  });

  test("el dueño anula una invitación antes de que la acepten", async ({ page }, testInfo) => {
    const stamp = `${testInfo.project.name}-${Date.now()}`;
    const salonId = await createOwnedSalon(
      page,
      `anula-${stamp}@example.com`,
      `Barberia Anula ${stamp}`,
    );
    const [toni] = await rest<{ id: string }[]>("staff", {
      method: "POST",
      body: { salon_id: salonId, name: "Toni" },
    });
    await page.goto(`/panel/salones/${salonId}/equipo/${toni?.id ?? ""}`);
    const access = page.getByRole("region", { name: "Acceso a Cortame" });
    await access.getByLabel("Su email").fill(`toni-${stamp}@example.com`);
    await access.getByRole("button", { name: "Invitar" }).click();
    await access.getByRole("button", { name: "Anular invitación" }).click();
    await expect(access.getByRole("status")).toHaveText("Invitación anulada.");
    await expect(access.getByLabel("Su email")).toBeVisible();
  });
});
