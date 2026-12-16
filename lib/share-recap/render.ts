import { roleArt, ROLES, type RoleId } from "../roles";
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

export async function renderPoster(model: PosterModel, signal: AbortSignal, illustration: readonly RoleId[] = []) {
  const paths = model.template === "cast" ? model.rows.map(r => roleArt(r.role))
    : illustration.length ? illustration.slice(0, 2).map(id => Object.hasOwn(ROLES, id) ? roleArt(id) : "/roles/back.webp")
    : ["/site/village-" + model.scene.art + ".webp"];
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
    document.fonts.load("800 28px 'Manrope Variable'", "Đêm chiến thắng")), signal)]);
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
    const font = () => { ctx.font = serif && !/[\u0102-\u01b0\u1ea0-\u1ef9]/u.test(value) ? "bold " + size + "px Georgia, serif" : (serif ? "800 " : "600 ") + size + "px 'Manrope Variable', Arial, sans-serif"; };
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
    ctx.lineWidth = 2;
    const shade = (y: number, h: number, from: string, to: string, x = 0, w = 1080) => {
      const fade = ctx.createLinearGradient(0, y, 0, y + h);
      fade.addColorStop(0, from);
      fade.addColorStop(1, to);
      ctx.fillStyle = fade;
      ctx.fillRect(x, y, w, h);
    };
    if (model.template === "cast") {
      const columns = story && model.rows.length <= 2 ? 1 : 2;
      const slots = Math.ceil(model.rows.length / columns);
      const h = Math.floor((bottom - top - 156) / slots) - 12;
      model.rows.forEach((row, i) => {
        const single = columns === 1 || (i % 2 === 0 && i === model.rows.length - 1);
        const w = single ? 950 : 468;
        const x = 65 + (i % columns) * 482;
        const y = top + 87 + Math.floor(i / columns) * (h + 12);
        const cx = x + w / 2;
        const tall = h > 550;
        const step = tall ? 48 : 34;
        const line = y + h - (row.hand.length + 3) * step - 7;
        ctx.fillStyle = "#251c16";
        ctx.fillRect(x, y, w, h);
        art(paths[i], x, y, w, line - y + 18);
        shade(line - 110, 128, "#251c1600", "#251c16", x, w);
        text(row.label, cx, line - 22, w - 24, tall ? 36 : 27, gold);
        text(row.final, cx, line + step * .5, w - 24, tall ? 44 : 32, paper, true);
        text(row.faction, cx, line + step * 1.5, w - 24, tall ? 32 : 26);
        text(row.status, cx, line + step * 2.5, w - 24, tall ? 32 : 26, row.won ? gold : paper);
        row.hand.forEach((label, j) => text(label, cx, line + step * (3.5 + j), w - 24, tall ? 30 : 26));
        ctx.strokeStyle = row.won ? gold : "#795b42";
        ctx.strokeRect(x, y, w, h);
      });
    } else {
      const { scene } = model;
      const verdict = model.template === "verdict";
      const titleY = bottom - (story ? 423 : 306);
      const end = titleY + 95;
      if (story && paths.length === 2) {
        const start = top + 86;
        const half = (end - start) / 2;
        art(paths[0], 36, start, 1008, half);
        art(paths[1], 36, start + half, 1008, half);
        ctx.fillStyle = gold;
        ctx.fillRect(36, start + half, 1008, 2);
      } else {
        const width = 1080 / paths.length;
        paths.forEach((path, i) => art(path, i * width, 0, width, end));
        if (paths.length === 2) {
          ctx.fillStyle = gold;
          ctx.fillRect(539, 0, 2, end);
        }
      }
      shade(0, top + 225, "#0e0907fc", "#0e090700");
      shade(titleY - (story ? 400 : 310), story ? 495 : 405, "#18131000", ink);
      ctx.shadowColor = "#0a0504";
      ctx.shadowBlur = 16;
      text(scene.kicker.toUpperCase(), 540, titleY - (story ? 121 : 97), 930, 29, gold);
      text(scene.title, 540, titleY, 940, verdict ? 114 : 88, paper, true);
      ctx.shadowBlur = 0;
      const divider = titleY + (story ? 103 : 80);
      ctx.fillStyle = "#a4865c";
      ctx.fillRect(254, divider, 253, 2);
      ctx.fillRect(573, divider, 253, 2);
      text("◆", 540, divider, 50, 26, gold);
      scene.lines.forEach((line, i) => text(line, 540, divider + (story ? 76 : 45) + i * (story ? 60 : 46), 946, 35, i ? gold : paper));
    }
    ctx.strokeStyle = "#b39261";
    for (const inset of [27, 36]) ctx.strokeRect(inset, inset, 1080 - inset*2, height - inset*2);
    if (images.has(sigil)) ctx.drawImage(images.get(sigil)!, 70, top, 62, 62);
    ctx.shadowColor = "#090605";
    ctx.shadowBlur = 6;
    text("WereWolf Chronicles", 331, top + 32, 385, 36, paper, true);
    if (model.template === "cast") text(model.heading, 777, top + 32, 466, 28, gold);
    ctx.shadowBlur = 0;
    text(model.watermark || "THE LEGEND LIVES ON", 540, bottom - 29, 938, 28, gold);
    signal.throwIfAborted();
    const blob = await encode(canvas, signal);
    if (!blob?.size || blob.type !== "image/png") throw Error("PNG unavailable");
    return { blob, shortened, fallback: images.size !== new Set([sigil, ...paths]).size };
  } finally {
    canvas.width = canvas.height = 0;
  }
}
