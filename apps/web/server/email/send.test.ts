import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { sendEmail } = await import("./send");

const email = { to: "ana@example.com", subject: "Asunto", html: "<p>Hola</p>", text: "Hola" };
const ics = {
  filename: "cita.ics",
  contentType: "text/calendar; method=PUBLISH",
  content: "BEGIN:VCALENDAR\r\n",
};

function fakeFetch(status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response("{}", { status });
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe("sendEmail", () => {
  it("sin Resend ni Mailpit no envía nada y no falla", async () => {
    const { fn, calls } = fakeFetch();
    expect(await sendEmail(email, { idempotencyKey: "k" }, { from: "x" }, fn)).toBe("skipped");
    expect(calls).toHaveLength(0);
  });

  it("con Resend manda el .ics en base64 y la clave de idempotencia", async () => {
    const { fn, calls } = fakeFetch();
    const result = await sendEmail(
      email,
      { idempotencyKey: "cita-1-confirmed-0", attachments: [ics] },
      { resendKey: "re_test", from: "Cortame <citas@cortame.test>", mailpitUrl: "http://mailpit" },
      fn,
    );
    expect(result).toBe("sent");
    expect(calls[0]?.url).toBe("https://api.resend.com/emails");
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer re_test");
    expect(headers["Idempotency-Key"]).toBe("cita-1-confirmed-0");
    const body = JSON.parse(String(calls[0]?.init.body)) as {
      to: string[];
      from: string;
      attachments: { filename: string; content: string }[];
    };
    expect(body.to).toEqual(["ana@example.com"]);
    expect(body.from).toBe("Cortame <citas@cortame.test>");
    expect(body.attachments).toEqual([
      { filename: "cita.ics", content: Buffer.from(ics.content).toString("base64") },
    ]);
  });

  it("sin Resend, en local y en la CI, usa Mailpit", async () => {
    const { fn, calls } = fakeFetch();
    const result = await sendEmail(
      email,
      { idempotencyKey: "k", attachments: [ics] },
      { from: "x", mailpitUrl: "http://127.0.0.1:54324" },
      fn,
    );
    expect(result).toBe("sent");
    expect(calls[0]?.url).toBe("http://127.0.0.1:54324/api/v1/send");
    const body = JSON.parse(String(calls[0]?.init.body)) as {
      Attachments: { Filename: string; ContentType: string }[];
    };
    expect(body.Attachments[0]).toMatchObject({
      Filename: "cita.ics",
      ContentType: ics.contentType,
    });
  });

  it("si el proveedor responde con error o no responde, devuelve failed sin lanzar", async () => {
    const { fn } = fakeFetch(500);
    expect(
      await sendEmail(email, { idempotencyKey: "k" }, { resendKey: "re", from: "x" }, fn),
    ).toBe("failed");
    const broken = vi.fn(async () => {
      throw new Error("red caída");
    }) as unknown as typeof fetch;
    expect(
      await sendEmail(email, { idempotencyKey: "k" }, { resendKey: "re", from: "x" }, broken),
    ).toBe("failed");
  });
});
