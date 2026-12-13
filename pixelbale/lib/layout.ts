export type Size = { label: string; width: number; height: number; enabled: boolean };
export type Type = "jpeg" | "png" | "webp";
export const kinds: Record<Type, string> = { jpeg: "JPEG", png: "PNG", webp: "WebP" };
export type Point = { x: number; y: number };
export type Settings = {
  sizes: Size[];
  fit: "cover" | "frame";
  background: string;
  alpha: boolean;
  quality: number;
  format: Type;
  template: string;
  cap: number;
  upscale: boolean;
  folders: boolean;
  dpi: number;
};
export type Profile = { name: string; settings: Settings };
export type Picture = {
  name: string;
  width: number;
  height: number;
  id: string;
  thumb: string;
  center: Point;
  file?: File;
};
export const templateDefault = "{name}-{size}";
const size = (label: string, width: number, height: number, enabled = true): Size => ({
  label,
  width,
  height,
  enabled,
});
export const defaultSizes: Size[] = [
  size("Square", 1000, 1000),
  size("Portrait", 800, 1000),
  size("Landscape", 1200, 900),
  size("Story", 1080, 1920, false),
];
export const defaults: Settings = {
  sizes: defaultSizes,
  fit: "cover",
  background: "#ffffff",
  alpha: false,
  quality: 90,
  format: "jpeg",
  template: templateDefault,
  cap: 0,
  upscale: false,
  folders: true,
  dpi: 0,
};
export const builtins: Profile[] = [
  { name: "Shop listings", settings: defaults },
  {
    name: "Social posts",
    settings: {
      ...defaults,
      sizes: [
        size("Square", 1080, 1080),
        size("Portrait", 1080, 1350),
        size("Story", 1080, 1920),
        size("Wide", 1200, 630),
      ],
    },
  },
  {
    name: "Art prints at 300 ppi",
    settings: {
      ...defaults,
      dpi: 300,
      quality: 96,
      fit: "frame",
      sizes: [
        size("4x6-in", 1200, 1800),
        size("5x7-in", 1500, 2100),
        size("8x10-in", 2400, 3000),
        size("A4", 2480, 3508),
      ],
    },
  },
  {
    name: "Lightweight web images",
    settings: {
      ...defaults,
      format: "webp",
      cap: 180,
      quality: 86,
      sizes: [size("Thumbnail", 480, 360), size("Large", 1200, 900)],
    },
  },
];
export const midpoint = { x: 0.5, y: 0.5 };
export const sample: Picture = {
  name: "studio-mug.jpg",
  width: 1536,
  height: 1024,
  id: "sample",
  thumb: "/studio-mug.jpg",
  center: midpoint,
};
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export function aspect(s: Size) {
  const d = gcd(s.width, s.height);
  return s.width / d + ":" + s.height / d;
}
export function geometry(
  pic: Pick<Picture, "width" | "height" | "center">,
  s: Size,
  o: Pick<Settings, "upscale" | "fit">,
) {
  const iw = pic.width,
    ih = pic.height;
  if ([iw, ih, s.width, s.height].some((n) => !Number.isInteger(n) || n < 1 || n > 100000))
    throw Error("Check that your dimensions are positive whole pixels.");
  const natural = Math.max(s.width / iw, s.height / ih);
  const isCover = o.fit === "cover";
  const needed = isCover ? natural : Math.min(s.width / iw, s.height / ih);
  const smaller = isCover && needed > 1 && !o.upscale;
  const factor = smaller ? 1 / needed : 1;
  const w = Math.max(1, Math.floor(s.width * factor + 1e-6)),
    h = Math.max(1, Math.floor(s.height * factor + 1e-6));
  const scale = isCover
    ? Math.max(w / iw, h / ih)
    : Math.min(o.upscale ? Infinity : 1, w / iw, h / ih);
  const sw = Math.min(iw, w / scale),
    sh = Math.min(ih, h / scale);
  const sx = clamp(pic.center.x * iw - sw / 2, 0, Math.max(0, iw - sw)),
    sy = clamp(pic.center.y * ih - sh / 2, 0, Math.max(0, ih - sh));
  const dw = Math.min(w, sw * scale),
    dh = Math.min(h, sh * scale);
  return {
    width: w,
    height: h,
    sx,
    sy,
    sw,
    sh,
    dx: (w - dw) / 2,
    dy: (h - dh) / 2,
    dw,
    dh,
    smaller,
    enlarged: scale > 1.000001,
    scale,
  };
}
export function safeName(raw: string) {
  const name = raw
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/\.{2,}/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[. -]+|[. -]+$/g, "")
    .slice(0, 112)
    .replace(/[. -]+$/g, "");
  if (!name) return "photo";
  return /^(con|nul|prn|aux|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name) ? "image-" + name : name;
}
export function nameFor(
  p: Pick<Picture, "name">,
  s: Size,
  o: Settings,
  i: number,
  geo: { width: number; height: number },
  seen: Set<string>,
) {
  const parts: Record<string, string> = {
    name: p.name.replace(/\.[^.]+$/, ""),
    size: s.label,
    width: String(geo.width),
    height: String(geo.height),
    index: String(i + 1).padStart(3, "0"),
  };
  const base = safeName(
    (o.template.trim() || templateDefault).replace(
      /\{(name|size|width|height|index)\}/g,
      (_, word) => parts[word],
    ),
  );
  const folder = o.folders ? safeName(s.label) + "/" : "",
    ext = o.format === "jpeg" ? "jpg" : o.format;
  let n = 1,
    result = folder + base + "." + ext;
  while (seen.has(result.toLowerCase())) {
    n++;
    result = folder + base + "-" + n + "." + ext;
  }
  seen.add(result.toLowerCase());
  return result;
}
export function isSize(v: Size) {
  return (
    typeof v?.label === "string" &&
    !!v.label.trim() &&
    v.label.length <= 36 &&
    Number.isInteger(v.width) &&
    Number.isInteger(v.height) &&
    v.width >= 32 &&
    v.height >= 32 &&
    v.width <= 8192 &&
    v.height <= 8192 &&
    v.width * v.height <= 24000000 &&
    typeof v.enabled === "boolean"
  );
}
export function valid(v: any): v is Settings {
  return (
    !!v &&
    Array.isArray(v.sizes) &&
    v.sizes.length > 0 &&
    v.sizes.length <= 12 &&
    v.sizes.every(isSize) &&
    ["cover", "frame"].includes(v.fit) &&
    /^#[0-9a-f]{6}$/i.test(v.background) &&
    ["alpha", "upscale", "folders"].every((k) => typeof v[k] === "boolean") &&
    ["jpeg", "png", "webp"].includes(v.format) &&
    Number.isInteger(v.quality) &&
    v.quality >= 25 &&
    v.quality <= 100 &&
    typeof v.template === "string" &&
    v.template.length <= 90 &&
    Number.isInteger(v.cap) &&
    v.cap >= 0 &&
    v.cap <= 50000 &&
    [0, 72, 96, 150, 300, 600].includes(v.dpi)
  );
}
export function validProfiles(v: unknown): v is Profile[] {
  return (
    Array.isArray(v) &&
    v.length <= 30 &&
    v.every((p) => typeof p?.name === "string" && p.name.length <= 60 && valid(p.settings))
  );
}
export function toPixels(w: number, h: number, dpi: number, unit: string) {
  const scale = unit === "in" ? dpi : unit === "cm" ? dpi / 2.54 : 1;
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}
export async function fitBytes<T extends { size: number }>(
  encode: (q: number) => Promise<T>,
  quality: number,
  cap: number,
) {
  let high = quality,
    low = Math.min(25, quality);
  const max = await encode(high);
  if (!cap || max.size <= cap) return { file: max, quality: high, hits: true };
  const min = await encode(low);
  if (min.size > cap) return { file: min, quality: low, hits: false };
  let file = min;
  while (high - low > 1) {
    const q = Math.floor((high + low) / 2);
    const next = await encode(q);
    if (next.size <= cap) {
      file = next;
      low = q;
    } else high = q;
  }
  return { file, quality: low, hits: true };
}
export function densityJPEG(raw: Uint8Array, dpi: number) {
  if (raw[0] !== 0xff || raw[1] !== 0xd8 || !dpi) return raw;
  if (raw[2] === 0xff && raw[3] === 0xe0 && String.fromCharCode(...raw.slice(6, 11)) === "JFIF\0") {
    const output = raw.slice();
    output[13] = 1;
    output[14] = output[16] = dpi >> 8;
    output[15] = output[17] = dpi & 255;
    return output;
  }
  const output = new Uint8Array(raw.length + 18);
  output.set(raw.subarray(0, 2));
  output.set(
    [255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0],
    2,
  );
  output.set(raw.subarray(2), 20);
  return output;
}
