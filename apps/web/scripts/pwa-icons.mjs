// Genera los iconos de la app instalable (RF-44) a partir de app/icon.svg.
// Uso: node scripts/pwa-icons.mjs. Los PNG resultantes se guardan en el repositorio.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile(new URL("../app/icon.svg", import.meta.url));
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url);

// Iconos normales: el SVG ya lleva el fondo de marca a sangre.
for (const size of [192, 512]) {
  await writeFile(
    out(`icon-${size}.png`),
    await sharp(svg, { density: 384 }).resize(size).png().toBuffer(),
  );
}

// Icono "maskable": el contenido ocupa el 80 % central (zona segura del 40 % de radio, W3C
// Manifest, https://www.w3.org/TR/appmanifest/#icon-masks) sobre el mismo color de fondo.
const inner = await sharp(svg, { density: 384 }).resize(410).png().toBuffer();
await writeFile(
  out("icon-maskable-512.png"),
  await sharp({ create: { width: 512, height: 512, channels: 4, background: "#0F6E6E" } })
    .composite([{ input: inner, gravity: "center" }])
    .png()
    .toBuffer(),
);
