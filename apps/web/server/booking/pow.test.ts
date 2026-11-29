import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createPowChallenge, verifyPowSolution, POW_TTL_SECONDS } = await import("./pow");
const { solveChallenge } = await import("../../lib/proof-of-work");

const secret = Buffer.from("s".repeat(32));
const now = 2_000_000_000;

describe("antibots (prueba de trabajo)", () => {
  it("acepta la solución correcta de un desafío propio", async () => {
    const challenge = await createPowChallenge(secret, now, 500);
    const solution = await solveChallenge(challenge);
    expect(solution).not.toBeNull();
    expect(await verifyPowSolution(secret, challenge, solution ?? -1, now)).toBe(true);
  });

  it("rechaza un número equivocado", async () => {
    const challenge = await createPowChallenge(secret, now, 500);
    const solution = (await solveChallenge(challenge)) ?? 0;
    expect(await verifyPowSolution(secret, challenge, (solution + 1) % 501, now)).toBe(false);
  });

  it("rechaza un desafío caducado", async () => {
    const challenge = await createPowChallenge(secret, now, 100);
    const solution = (await solveChallenge(challenge)) ?? 0;
    expect(await verifyPowSolution(secret, challenge, solution, now + POW_TTL_SECONDS + 1)).toBe(
      false,
    );
  });

  it("rechaza un desafío inventado o firmado con otro secreto", async () => {
    const challenge = await createPowChallenge(Buffer.from("x".repeat(32)), now, 100);
    const solution = (await solveChallenge(challenge)) ?? 0;
    expect(await verifyPowSolution(secret, challenge, solution, now)).toBe(false);
    const easier = { ...challenge, max: 1 };
    expect(await verifyPowSolution(secret, easier, solution, now)).toBe(false);
  });
});
