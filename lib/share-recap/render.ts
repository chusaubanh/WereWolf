import { roleArt } from "../roles";
import type { PosterModel } from "./model";

const gold = "#e5bf80", paper = "#fff1d8", ink = "#181310";
const sigil = "/brand/werewolf-sigil.svg";

async function bounded<T>(promise: Promise<T>, signal: AbortSignal, timeout = 3500) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel!: () => void;
  const deadline = new Promise<null>(resolve => {
    cancel = () => resolve(null);
    timer = setTimeout(cancel, timeout);
    signal.addEventListener("abort", cancel, { once: true });
  });
  try { return await Promise.race([promise.catch(() => null), deadline]); }
  finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    signal.throwIfAborted();
  }
}

// Chromium can defer main-thread PNG encoding for several seconds after a download.
async function encode(canvas: HTMLCanvasElement | OffscreenCanvas, signal: AbortSignal) {
  if (canvas instanceof HTMLCanvasElement)
    return bounded(new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png")), signal, 15000);
  if (typeof Worker !== "undefined" && typeof createImageBitmap === "function") {
    let worker: Worker | undefined;
    let pixels: ImageBitmap | undefined;
    try {
      pixels = await createImageBitmap(canvas);
      signal.throwIfAborted();
      const image = pixels;
      const encoder = new Worker("/poster-png.js");
      worker = encoder;
      const result = await bounded(new Promise<Blob | null>(resolve => {
        encoder.onmessage = e => resolve(e.data);
        encoder.onerror = event => { event.preventDefault(); resolve(null); };
        encoder.postMessage(image, [image]);
      }), signal);
      if (result instanceof Blob && result.type === "image/png" && result.size) return result;
    } catch {
      signal.throwIfAborted();
    } finally {
      worker?.terminate();
      pixels?.close();
    }
  }
  return bounded(canvas.convertToBlob({ type: "image/png" }), signal, 15000);
}

export async function renderPoster(model: PosterModel, signal: AbortSignal) {
  const paths = model.template === "cast" ? model.rows.map(r => roleArt(r.role)) : ["/site/village-" + model.scene.art + ".webp"];
  const queue = [...new Set([sigil, ...paths])];
  const images = new Map<string, HTMLImageElement>();
  async function load() {
    while (queue.length) {
      signal.throwIfAborted();
      const path = queue.pop()!;
      const img = new Image();
      img.src = path;
      if (await bounded(img.decode().then(() => true), signal)) images.set(path, img);
      else img.removeAttribute("src");
    }
  }
  await Promise.all([load(), load(), load(), bounded(Promise.resolve().then(() =>
    document.fonts.load("600 28px 'Manrope Variable'", "Đêm chiến thắng")), signal)]);
  signal.throwIfAborted();
  const canvas = typeof OffscreenCanvas !== "undefined" && typeof OffscreenCanvas.prototype.convertToBlob === "function"
    ? new OffscreenCanvas(1080, 1) : document.createElement("canvas");
  const story = model.format === "story";
  const top = story ? 258 : 64;
  canvas.width = 1080;
  const height = canvas.height = story ? 1920 : 1080;
  const bottom = height - top;
  const ctx = canvas.getContext("2d", { alpha: false }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw Error("Canvas unavailable");
  let shortened = false;
  const text = (value: string, x: number, y: number, width: number, size: number, color = paper, serif = false) => {
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const font = () => { ctx.font = serif && !/[\u0102-\u01b0\u1ea0-\u1ef9]/u.test(value) ? "bold " + size + "px Georgia, serif" : "600 " + size + "px 'Manrope Variable', Arial, sans-serif"; };
    font();
    while (size > 26 && ctx.measureText(value).width > width) { size -= 1; font(); }
    if (ctx.measureText(value).width > width) {
      shortened = true;
      const chars = Array.from(new Intl.Segmenter().segment(value), part => part.segment);
      while (chars.length && ctx.measureText(chars.join("") + "…").width > width) chars.pop();
      value = chars.join("") + "…";
    }
    ctx.fillText(value, x, y);
  };
  const art = (path: string, x: number, y: number, w: number, h: number) => {
    const image = images.get(path);
    ctx.fillStyle = "#372a20";
    ctx.fillRect(x, y, w, h);
    if (!image) return;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(image, (image.naturalWidth - sw)/2, (image.naturalHeight - sh) * (model.template === "cast" ? 0.12 : 0.5), sw, sh, x, y, w, h);
  };
  try {
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, 1080, height);
    ctx.strokeStyle = "#926f49";
    ctx.lineWidth = 2;
    for (const inset of [27, 36]) ctx.strokeRect(inset, inset, 1080 - inset*2, height - inset*2);
    if (images.has(sigil)) ctx.drawImage(images.get(sigil)!, 70, top, 62, 62);
    text("WereWolf Chronicles", 331, top + 32, 385, 36, paper, true);
    text(model.template === "cast" ? model.heading : model.scene.kicker, 777, top + 32, 466, 28, gold);
    if (model.template === "cast") {
      const slots = Math.ceil(model.rows.length / 2);
      const h = Math.min(600, Math.floor((bottom - top - 156) / slots) - 12);
      model.rows.forEach((row, i) => {
        const x = i % 2 === 0 && i === model.rows.length - 1 ? 306 : 65 + (i % 2) * 482;
        const y = top + 87 + (bottom - top - 156 - slots * (h + 12)) / 2 + Math.floor(i / 2) * (h + 12);
        const cx = x + 234;
        ctx.fillStyle = "#281f19";
        ctx.fillRect(x, y, 468, h);
        const imageHeight = h - (row.hand.length ? 236 : 174);
        art(paths[i], x, y, 468, imageHeight);
        ctx.strokeStyle = row.won ? gold : "#70553d";
        ctx.strokeRect(x, y, 468, h);
        const line = y + imageHeight;
        text(row.label, cx, line + 27, 442, 27, gold);
        text(row.final, cx, line + 66, 442, 31, paper, true);
        text(row.faction, cx, line + 105, 442, 26);
        text(row.status, cx, line + 141, 442, 26, row.won ? gold : paper);
        row.hand.forEach((label, j) => text(label, cx, line + 177 + j * 34, 442, 26));
      });
    } else {
      const { scene } = model;
      const end = bottom - (story ? 495 : 380);
      art(paths[0], 65, top + 88, 950, end - top - 88);
      ctx.strokeRect(65, top + 88, 950, end - top - 88);
      text("◆", 540, end + 37, 80, 26, gold);
      text(scene.title, 540, end + (story ? 132 : 106), 935, 82, paper, true);
      scene.lines.forEach((line, i) => text(line, 540, end + (story ? 238 : 191) + i * (story ? 64 : 47), 946, 34, i ? gold : paper));
    }
    text(model.watermark || "THE LEGEND LIVES ON", 540, bottom - 29, 938, 28, gold);
    signal.throwIfAborted();
    const blob = await encode(canvas, signal);
    if (!blob?.size || blob.type !== "image/png") throw Error("PNG unavailable");
    return { blob, shortened, fallback: images.size !== new Set([sigil, ...paths]).size };
  } finally {
    canvas.width = canvas.height = 0;
  }
}
