// Run from the project root with Node and the Sharp renderer installed by Next.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import assert from "node:assert/strict";

const read = path => readFile(path, "utf8");
const symbol = await read("public/brand/werewolf-sigil.svg");
const small = await read("app/icon.svg");
const lettering = await read("public/brand/werewolf-wordmark.svg");
const body = svg => svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>")).trim();
const canvas = (w, h, content) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">\n${content}\n</svg>\n`;
const png = (svg, size) => sharp(Buffer.from(svg), { density: 288 }).resize(size).png().toBuffer();
const tile = scale => canvas(256, 256, `<rect width="256" height="256" fill="#191411"/>
<g transform="translate(128 128) scale(${scale}) translate(-128 -128)">${body(symbol)}</g>`);
for (const [name, size, scale] of [
  ["app/apple-icon.png", 180, .84], ["public/icons/app-192.png", 192, .84],
  ["public/icons/app-512.png", 512, .84], ["public/icons/maskable-512.png", 512, .66],
]) await writeFile(name, await png(tile(scale), size));

// ICO directory entries reference the PNG payloads by byte offset.
const sizes = [16, 32, 48];
const frames = await Promise.all(sizes.map(size => png(small, size)));
const header = Buffer.alloc(6 + frames.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach((frame, i) => {
  const entry = 6 + i * 16;
  header[entry] = header[entry + 1] = sizes[i];
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(frame.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
});
const ico = Buffer.concat([header, ...frames]);
assert.equal(ico.length, offset);
for (const [index, size] of sizes.entries()) {
  const start = ico.readUInt32LE(6 + 16 * index + 12);
  const { width, height } = await sharp(ico.subarray(start)).metadata();
  assert.deepEqual([width, height], [size, size]);
}
await writeFile("app/favicon.ico", ico);

// Android launchers may crop everything outside the central 80% diameter.
const rgb = await sharp("public/icons/maskable-512.png").removeAlpha().raw().toBuffer();
for (let i = 0; i < 512 * 512; i++) {
  if (rgb[i * 3] > rgb[0] + 4)
    assert(Math.hypot(i % 512 - 255.5, Math.floor(i / 512) - 255.5) <= 512 * .4, "Maskable mark exceeds safe circle");
}

const save = (name, svg) => writeFile("docs/identity/" + name + ".svg", svg);
for (const [name, color] of [["ink", "#191411"], ["white", "#ffffff"]])
  await save(name, symbol.replace("#f3cb91", color));
const word = `<g fill="#e4d8ca">${body(lettering)}</g>`;
await save("horizontal", canvas(1100, 256, body(symbol) + `<g transform="translate(296 62)">${word}</g>`));
await save("stacked", canvas(804, 448, `<g transform="translate(242 0) scale(1.25)">${body(symbol)}</g>
<g transform="translate(0 316)">${word}</g>`));
