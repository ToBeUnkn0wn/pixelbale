import {
  geometry,
  safeName,
  nameFor,
  fitBytes,
  densityJPEG,
  midpoint,
  type Picture,
  type Settings,
  type Size,
} from "./layout.ts";
import { zipSync, strToU8 } from "fflate";
export type Rendered = {
  path: string;
  file: Blob;
  quality: number;
  width: number;
  height: number;
  warning: string;
  input: string;
};
export type Progress = { done: number; total: number; name: string };
export const maxPhotos = 60;
const prettyError = (err: unknown) => (err instanceof Error ? err.message : "Unsupported image");
function encode(canvas: HTMLCanvasElement, mime: string, q: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (file) => {
        if (!file || file.type !== mime) {
          reject(
            Error(
              "This browser couldn’t write " +
                mime.slice(6).toUpperCase() +
                ". Try JPEG or smaller dimensions.",
            ),
          );
          return;
        }
        resolve(file);
      },
      mime,
      q / 100,
    ),
  );
}
async function decode(blob: Blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return {
        source: bitmap as CanvasImageSource,
        width: bitmap.width,
        height: bitmap.height,
        free: () => bitmap.close(),
      };
    } catch {}
  }
  const src = URL.createObjectURL(blob),
    img = new Image();
  try {
    img.src = src;
    await img.decode();
    return {
      source: img as CanvasImageSource,
      width: img.naturalWidth,
      height: img.naturalHeight,
      free: () => URL.revokeObjectURL(src),
    };
  } catch {
    URL.revokeObjectURL(src);
    throw Error(
      "Cannot decode this photo. Use a JPEG, PNG, AVIF or WebP that your browser can read.",
    );
  }
}
export async function readPicture(file: File): Promise<Picture> {
  if (
    !/\.(?:jpe?g|png|webp|avif|jfif)$/i.test(file.name) &&
    !/^image\/(?:jpeg|png|webp|avif)$/.test(file.type)
  )
    throw Error("Use JPEG, PNG, WebP or AVIF files.");
  if (file.size > 45 * 1024 * 1024) throw Error("Use photos of 45 MB or less.");
  const b = await decode(file),
    c = document.createElement("canvas");
  try {
    if (!b.width || !b.height || b.width * b.height > 55000000)
      throw Error("Use photos up to 55 megapixels.");
    const f = Math.min(1, 1500 / Math.max(b.width, b.height));
    c.width = Math.max(1, Math.round(b.width * f));
    c.height = Math.max(1, Math.round(b.height * f));
    const ctx = c.getContext("2d");
    if (!ctx) throw Error("This browser cannot draw image previews.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(b.source, 0, 0, c.width, c.height);
    const blob = await encode(c, "image/png", 100);
    return {
      name: file.name,
      thumb: URL.createObjectURL(blob),
      center: { ...midpoint },
      id: crypto.randomUUID(),
      width: b.width,
      height: b.height,
      file,
    };
  } finally {
    b.free();
    c.width = 0;
    c.height = 0;
  }
}
export function paint(
  c: HTMLCanvasElement,
  b: CanvasImageSource,
  p: Picture,
  s: Size,
  o: Settings,
) {
  const g = geometry(p, s, o);
  c.width = g.width;
  c.height = g.height;
  const ctx = c.getContext("2d");
  if (!ctx) throw Error("Canvas memory unavailable. Try fewer or smaller images.");
  if (!o.alpha || o.format === "jpeg") {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, g.width, g.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(b, g.sx, g.sy, g.sw, g.sh, g.dx, g.dy, g.dw, g.dh);
  return g;
}
export async function renderSize(
  c: HTMLCanvasElement,
  b: CanvasImageSource,
  p: Picture,
  s: Size,
  o: Settings,
  index: number,
  used: Set<string>,
): Promise<Rendered> {
  const g = paint(c, b, p, s, o);
  const write = async (q: number) => {
    const file = await encode(c, "image/" + o.format, q);
    if (o.format === "jpeg" && o.dpi) {
      const data = densityJPEG(new Uint8Array(await file.arrayBuffer()), o.dpi);
      return new Blob([new Uint8Array(data)], { type: "image/jpeg" });
    }
    return file;
  };
  const encoded = await fitBytes(
    write,
    o.format === "png" ? 100 : o.quality,
    o.format === "png" ? 0 : o.cap * 1000,
  );
  const path = nameFor(p, s, o, index, g, used);
  const warning = [
    g.smaller ? "Smaller than requested to avoid enlarging" : g.enlarged ? "Upscaled" : "",
    encoded.hits ? "" : "Over " + o.cap + " KB at minimum quality",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    path,
    file: encoded.file,
    quality: encoded.quality,
    width: g.width,
    height: g.height,
    warning,
    input: p.name,
  };
}
export async function build(
  pictures: Picture[],
  settings: Settings,
  signal: AbortSignal,
  progress: (p: Progress) => void,
) {
  const sizes = settings.sizes.filter((s) => s.enabled),
    total = pictures.length * sizes.length,
    files: Rendered[] = [],
    errors: string[] = [],
    used = new Set<string>();
  if (!sizes.length || !pictures.length) throw Error("Choose a photo and at least one size.");
  if (total > 240) throw Error("Export up to 240 files at a time. Choose fewer sizes or photos.");
  const canvas = document.createElement("canvas");
  let bytes = 0,
    done = 0,
    full = false;
  for (const [i, pic] of pictures.entries()) {
    if (signal.aborted || full) break;
    let bitmap: Awaited<ReturnType<typeof decode>> | undefined;
    try {
      const original =
        pic.file ??
        (await fetch("/studio-mug.jpg", { signal }).then((r) => {
          if (!r.ok) throw Error("The sample could not be loaded.");
          return r.blob();
        }));
      if (!original) throw Error("The image data is missing.");
      bitmap = await decode(original);
      for (const s of sizes) {
        if (signal.aborted) break;
        progress({ done, total, name: pic.name + " · " + s.label });
        try {
          const output = await renderSize(canvas, bitmap.source, pic, s, settings, i, used);
          bytes += output.file.size;
          if (bytes > 175000000) {
            errors.push(
              "This batch has reached 175 MB. Export the remaining photos in a smaller batch.",
            );
            full = true;
            break;
          }
          files.push(output);
        } catch (e) {
          errors.push(pic.name + " · " + s.label + " · " + prettyError(e));
        }
        done++;
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } catch (e) {
      errors.push(pic.name + " · " + prettyError(e));
      done += sizes.length;
    } finally {
      bitmap?.free();
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  if (signal.aborted) throw Error("Export cancelled. Your photos are still here.");
  return { files, errors };
}
export async function archive(files: Rendered[]) {
  const list: Record<string, Uint8Array> = {};
  const log = [["file", "pixels", "bytes", "quality", "notes"]];
  for (const x of files) {
    list[x.path] = new Uint8Array(await x.file.arrayBuffer());
    log.push([x.path, x.width + "x" + x.height, String(x.file.size), String(x.quality), x.warning]);
  }
  const csv = log
    .map((row) =>
      row
        .map((s) => '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"')
        .join(","),
    )
    .join("\r\n");
  list["export-report.csv"] = strToU8(csv);
  return new Blob([new Uint8Array(zipSync(list, { level: 0 }))], { type: "application/zip" });
}
