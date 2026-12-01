import { describe, expect, it, vi, beforeEach } from "vitest";

/**
 * Los correos de una cita solo van al email que se escribió al hacerla, nunca al de la
 * ficha del cliente (ADR 0019). Si alguien reserva con el móvil de otra persona, a esa
 * persona no le llega nada.
 */

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  row: null as Record<string, unknown> | null,
  selects: [] as string[],
  sent: [] as { to: string; subject: string }[],
}));

vi.mock("../env", () => ({ serverEnv: () => ({ SITE_URL: "https://cortame.test" }) }));
vi.mock("../env/test-mode", () => ({ isTestModeFromProcess: () => false }));
vi.mock("./send", () => ({
  sendEmail: vi.fn(async (email: { to: string; subject: string }) => {
    state.sent.push({ to: email.to, subject: email.subject });
    return "sent";
  }),
}));
vi.mock("../supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: (columns: string) => {
        state.selects.push(columns);
        return { eq: () => ({ maybeSingle: async () => ({ data: state.row }) }) };
      },
    }),
  }),
}));

const { sendAppointmentEmail } = await import("./appointment-emails");

const TOKEN = "a".repeat(43);

function appointment(contactEmail: string | null) {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    starts_at: "2030-01-10T09:00:00Z",
    ends_at: "2030-01-10T09:35:00Z",
    locale: "es",
    sequence: 0,
    contact_email: contactEmail,
    // Si la consulta leyera la ficha, este sería el email equivocado.
    clients: { email: "ficha@example.com", name: "Persona de la ficha" },
    salons: {
      slug: "barberia-toni",
      name: "Barbería Toni",
      address: "Carrer Major 1",
      phone: "+34931112233",
      time_zone: "Europe/Madrid",
    },
    appointment_items: [{ position: 1, service_name: "Corte", staff: { name: "Toni" } }],
  };
}

beforeEach(() => {
  state.row = null;
  state.selects = [];
  state.sent = [];
});

describe("sendAppointmentEmail", () => {
  it("envía al email escrito en la reserva, no al de la ficha", async () => {
    state.row = appointment("quien.reserva@example.com");
    expect(await sendAppointmentEmail("confirmed", "id", TOKEN)).toBe("sent");
    expect(state.sent).toEqual([expect.objectContaining({ to: "quien.reserva@example.com" })]);
  });

  it("no lee los datos de la ficha del cliente", async () => {
    state.row = appointment("quien.reserva@example.com");
    await sendAppointmentEmail("confirmed", "id", TOKEN);
    expect(state.selects[0]).toContain("contact_email");
    expect(state.selects[0]).not.toContain("clients");
  });

  it("si la cita no tiene email, no envía nada aunque la ficha tenga uno", async () => {
    state.row = appointment(null);
    expect(await sendAppointmentEmail("cancelled", "id", null)).toBe("skipped");
    expect(state.sent).toHaveLength(0);
  });
});
