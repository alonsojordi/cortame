import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, processImage, sniffImageType } from "./image";

async function jpegWithExif(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#1C9A9A" } })
    .withExif({ IFD0: { Copyright: "Secreto del fotógrafo", ImageDescription: "Casa de Juan" } })
    .jpeg()
    .toBuffer();
}

describe("subida de imágenes del salón", () => {
  it("la entrada de prueba lleva EXIF", async () => {
    const meta = await sharp(await jpegWithExif(100, 100)).metadata();
    expect(meta.exif).toBeDefined();
  });

  it("quita el EXIF, recodifica a WebP y reduce el tamaño del logotipo", async () => {
    const result = await processImage(await jpegWithExif(2000, 1000), "logo");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(512);
    expect(result.data.toString("latin1")).not.toContain("Casa de Juan");
  });

  it("la portada sale a 1600 × 800", async () => {
    const result = await processImage(await jpegWithExif(3000, 3000), "cover");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data).metadata();
    expect([meta.width, meta.height]).toEqual([1600, 800]);
  });

  it("no agranda un logotipo pequeño", async () => {
    const result = await processImage(await jpegWithExif(64, 64), "logo");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((await sharp(result.data).metadata()).width).toBe(64);
  });

  it("gira la imagen según la orientación EXIF", async () => {
    const tall = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "#fff" },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const result = await processImage(tall, "logo");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data).metadata();
    expect(meta.height).toBeGreaterThan(meta.width ?? 0);
  });

  it.each([
    ["SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ["GIF", Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "latin1")],
    ["PDF", Buffer.from("%PDF-1.7\n")],
    ["texto con extensión de imagen", Buffer.from("hola, esto no es una imagen")],
  ])("rechaza %s por su contenido", async (_name, bytes) => {
    expect(await processImage(bytes, "logo")).toEqual({ ok: false, error: "type" });
  });

  it("rechaza un archivo vacío, uno demasiado grande y uno corrupto", async () => {
    expect(await processImage(new Uint8Array(), "logo")).toEqual({ ok: false, error: "empty" });
    const big = Buffer.alloc(MAX_UPLOAD_BYTES + 1);
    big[0] = 0xff;
    big[1] = 0xd8;
    big[2] = 0xff;
    expect(await processImage(big, "logo")).toEqual({ ok: false, error: "tooLarge" });
    const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50, 1)]);
    expect(await processImage(broken, "logo")).toEqual({ ok: false, error: "corrupt" });
  });

  it("detecta el tipo por los primeros bytes", async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#000" } })
      .png()
      .toBuffer();
    expect(sniffImageType(png)).toBe("png");
    const webp = await sharp(png).webp().toBuffer();
    expect(sniffImageType(webp)).toBe("webp");
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
