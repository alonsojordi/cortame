import { crc32, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createZip } from "./zip";

/** Lector mínimo para comprobar el ZIP leyendo el directorio central, como hace unzip. */
function readZip(zip: Buffer): { name: string; data: Buffer; flags: number }[] {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  let pos = zip.readUInt32LE(end + 16);
  const files = [];
  for (let i = 0; i < count; i += 1) {
    expect(zip.readUInt32LE(pos)).toBe(0x02014b50);
    const flags = zip.readUInt16LE(pos + 8);
    const method = zip.readUInt16LE(pos + 10);
    const crc = zip.readUInt32LE(pos + 16);
    const size = zip.readUInt32LE(pos + 20);
    const originalSize = zip.readUInt32LE(pos + 24);
    const nameLength = zip.readUInt16LE(pos + 28);
    const extraLength = zip.readUInt16LE(pos + 30);
    const commentLength = zip.readUInt16LE(pos + 32);
    const local = zip.readUInt32LE(pos + 42);
    const name = zip.subarray(pos + 46, pos + 46 + nameLength).toString("utf8");
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const body = zip.subarray(start, start + size);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    expect(data.length).toBe(originalSize);
    expect(crc32(data)).toBe(crc);
    files.push({ name, data, flags });
    pos += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

describe("createZip", () => {
  const modified = new Date("2026-12-03T10:45:30Z");

  it("guarda cada archivo con su nombre y contenido", () => {
    const text = "nombre,móvil\r\nÁngela Peña,+34600111222\r\n".repeat(50);
    const zip = createZip(
      [
        { name: "clientes.csv", data: Buffer.from(text, "utf8") },
        { name: "LEEME.txt", data: Buffer.from("hola") },
      ],
      modified,
    );
    const files = readZip(zip);
    expect(files.map((f) => f.name)).toEqual(["clientes.csv", "LEEME.txt"]);
    expect(files[0]?.data.toString("utf8")).toBe(text);
    expect(files[1]?.data.toString()).toBe("hola");
  });

  it("marca los nombres como UTF-8", () => {
    const [file] = readZip(
      createZip([{ name: "citas-ñandú.csv", data: Buffer.from("a") }], modified),
    );
    expect(file?.name).toBe("citas-ñandú.csv");
    expect((file?.flags ?? 0) & 0x0800).toBe(0x0800);
  });

  it("admite un archivo vacío y un zip sin archivos", () => {
    expect(
      readZip(createZip([{ name: "vacio.txt", data: Buffer.alloc(0) }], modified))[0]?.data.length,
    ).toBe(0);
    expect(readZip(createZip([], modified))).toEqual([]);
  });

  it("no comprime lo que no se encoge", () => {
    const random = Buffer.from(Array.from({ length: 64 }, (_, i) => (i * 37 + 11) % 251));
    expect(readZip(createZip([{ name: "x.bin", data: random }], modified))[0]?.data).toEqual(
      random,
    );
  });
});
