import { describe, expect, it, vi } from "vitest";

/**
 * La página del enlace de gestión saluda con el nombre que se escribió en la cita, nunca
 * con el de la ficha del cliente (ADR 0019).
 */

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({ selects: [] as string[] }));

vi.mock("../supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: (columns: string) => {
        state.selects.push(columns);
        return {
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: "00000000-0000-4000-8000-000000000001",
                status: "confirmed",
                starts_at: "2030-01-10T09:00:00Z",
                ends_at: "2030-01-10T09:35:00Z",
                contact_name: "Quien reserva",
                clients: { name: "Persona de la ficha" },
                salons: {
                  slug: "barberia-toni",
                  name: "Barbería Toni",
                  address: null,
                  phone: null,
                  time_zone: "Europe/Madrid",
                  booking_min_notice_minutes: 60,
                },
                appointment_items: [
                  {
                    position: 1,
                    service_id: null,
                    service_name: "Corte",
                    staff_id: "00000000-0000-4000-8000-000000000002",
                    staff: { name: "Toni" },
                  },
                ],
              },
            }),
          }),
        };
      },
    }),
  }),
}));

const { getManagedAppointment } = await import("./queries");

describe("getManagedAppointment", () => {
  it("saluda con el nombre de la cita y no lee la ficha", async () => {
    const appointment = await getManagedAppointment("a".repeat(43));
    expect(appointment?.clientName).toBe("Quien reserva");
    expect(state.selects[0]).toContain("contact_name");
    expect(state.selects[0]).not.toContain("clients");
  });
});
