import { describe, expect, it } from "vitest";
import {
  clientContactSchema,
  clientNoteSchema,
  foldSearch,
  mergeClientsSchema,
  searchClients,
} from "./client";

const id = "a7000000-0000-4000-8000-000000000001";
const other = "a7000000-0000-4000-8000-000000000002";

describe("clientContactSchema", () => {
  it("normaliza el móvil a E.164 y el email vacío a null", () => {
    const result = clientContactSchema.parse({
      clientId: id,
      name: "  Ana Ruiz ",
      phone: "600 11 22 33",
      email: "",
    });
    expect(result).toEqual({ clientId: id, name: "Ana Ruiz", phone: "+34600112233", email: null });
  });

  it("pone el email en minúsculas", () => {
    const result = clientContactSchema.parse({
      clientId: id,
      name: "Ana",
      phone: "+34600112233",
      email: " Ana@Example.COM ",
    });
    expect(result.email).toBe("ana@example.com");
  });

  it("una ficha puede tener solo email (sin móvil) o solo móvil", () => {
    expect(
      clientContactSchema.parse({ clientId: id, name: "Ana", phone: "", email: "a@b.es" }),
    ).toMatchObject({ phone: null, email: "a@b.es" });
    expect(
      clientContactSchema.parse({ clientId: id, name: "Ana", phone: "600112233", email: "" }),
    ).toMatchObject({ phone: "+34600112233", email: null });
  });

  it("la ficha necesita móvil o email: sin ninguno falla en `contact`", () => {
    const result = clientContactSchema.safeParse({
      clientId: id,
      name: "Ana",
      phone: "",
      email: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0])).toEqual(["contact"]);
  });

  it.each([
    ["nombre vacío", { name: " ", phone: "600112233", email: "" }],
    ["nombre largo", { name: "a".repeat(81), phone: "600112233", email: "" }],
    ["móvil no válido", { name: "Ana", phone: "12", email: "" }],
    ["email no válido", { name: "Ana", phone: "600112233", email: "ana@" }],
  ])("rechaza %s", (_label, value) => {
    expect(clientContactSchema.safeParse({ clientId: id, ...value }).success).toBe(false);
  });
});

describe("notas y unión", () => {
  it("una nota técnica no puede estar vacía ni pasar de 2000 caracteres", () => {
    expect(clientNoteSchema.safeParse({ clientId: id, body: "  " }).success).toBe(false);
    expect(clientNoteSchema.safeParse({ clientId: id, body: "x".repeat(2001) }).success).toBe(
      false,
    );
    expect(clientNoteSchema.safeParse({ clientId: id, body: "6.5 + 20 vol" }).success).toBe(true);
  });

  it("no se une una ficha consigo misma", () => {
    expect(mergeClientsSchema.safeParse({ keepId: id, removeId: id }).success).toBe(false);
    expect(mergeClientsSchema.safeParse({ keepId: id, removeId: other }).success).toBe(true);
  });
});

describe("searchClients (RF-25)", () => {
  it("una ficha sin móvil se encuentra por nombre y no rompe la búsqueda por teléfono", () => {
    const list = [
      { name: "Ana", phone: null },
      { name: "Eva", phone: "+34600111222" },
    ];
    expect(searchClients(list, "ana").map((c) => c.name)).toEqual(["Ana"]);
    expect(searchClients(list, "600 111").map((c) => c.name)).toEqual(["Eva"]);
  });

  const clients = [
    { name: "María José Peña", phone: "+34600111222" },
    { name: "Nuria Çelik", phone: "+34611333444" },
    { name: "Joan Pere", phone: "+34622555666" },
  ];

  it("no distingue mayúsculas ni tildes", () => {
    expect(foldSearch("Peña ÇÁ")).toBe("pena ca");
    expect(searchClients(clients, "maria jose").map((c) => c.name)).toEqual(["María José Peña"]);
    expect(searchClients(clients, "PEÑA").map((c) => c.name)).toEqual(["María José Peña"]);
    expect(searchClients(clients, "celik").map((c) => c.name)).toEqual(["Nuria Çelik"]);
  });

  it("cada palabra tiene que estar en el nombre, en cualquier orden", () => {
    expect(searchClients(clients, "pere joan")).toHaveLength(1);
    expect(searchClients(clients, "joan maria")).toHaveLength(0);
  });

  it("busca por teléfono con o sin espacios ni prefijo", () => {
    expect(searchClients(clients, "611 333").map((c) => c.name)).toEqual(["Nuria Çelik"]);
    expect(searchClients(clients, "+34 622").map((c) => c.name)).toEqual(["Joan Pere"]);
    expect(searchClients(clients, "0034600111").map((c) => c.name)).toEqual(["María José Peña"]);
  });

  it("sin texto devuelve todos y sin coincidencias, ninguno", () => {
    expect(searchClients(clients, "  ")).toHaveLength(3);
    expect(searchClients(clients, "zzz")).toHaveLength(0);
  });
});

describe("móviles ficticios de fichas suprimidas", () => {
  it("no se acepta el prefijo +999, ni escrito con 00", () => {
    const accepted = clientContactSchema.safeParse({
      clientId: id,
      name: "Ana",
      phone: "+999 1234567890",
      email: "",
    });
    expect(accepted.success).toBe(false);
    expect(
      clientContactSchema.safeParse({
        clientId: id,
        name: "Ana",
        phone: "00999123456789",
        email: "",
      }).success,
    ).toBe(false);
  });
});
