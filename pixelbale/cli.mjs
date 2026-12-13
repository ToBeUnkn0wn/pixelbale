#!/usr/bin/env node
import { parseArgs } from "node:util";
import { basename } from "node:path";
import { readFile, writeFile, stat } from "node:fs/promises";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { defaults, valid } from "./lib/layout.ts";
import { archive, renderSize, maxPhotos } from "./lib/render.ts";
const usage = `PixelBale · generate several sizes of local photos in a single ZIP

node pixelbale/cli.mjs photo.jpg ... --out photos.zip [options]

--size WIDTHxHEIGHT     Repeat to add sizes, e.g. --size 1000x1000 --size 800x1000
--format jpeg|webp|png  JPEG by default
--quality 25-100        Default 90
--max-kb 200            Soft decimal KB target for JPEG or WebP
--focus 0.5,0.5         Focal point as fractions of width,height
--pad                   Fit the whole image with padding
--enlarge               Allow upscaling
--transparent           Preserve transparency for PNG and WebP
--ppi 300               Tag JPEG with 72, 96, 150, 300 or 600 ppi
--name PATTERN          Default {name}-{size}. Also supports {index}, {width}, {height}

Only local raster image files are supported. Output must be a new ZIP.`;
async function main() {
  const v = parseArgs({
    allowPositionals: true,
    options: {
      size: { type: "string", multiple: true },
      format: { type: "string" },
      out: { type: "string" },
      quality: { type: "string" },
      "max-kb": { type: "string" },
      ppi: { type: "string" },
      focus: { type: "string" },
      pad: { type: "boolean" },
      transparent: { type: "boolean" },
      enlarge: { type: "boolean" },
      name: { type: "string" },
      help: { type: "boolean" },
    },
  });
  const args = v.values;
  if (args.help || !v.positionals.length) {
    console.log(usage);
    if (!args.help) process.exitCode = 1;
    return;
  }
  if (!args.out?.toLowerCase().endsWith(".zip")) throw Error("Set --out to a new ZIP filename.");
  const sizes = args.size
    ? args.size.map((spec) => {
        if (!/^[0-9]+x[0-9]+$/.test(spec)) throw Error("Use --size 1200x900.");
        const [width, height] = spec.split("x").map(Number);
        return { width, height, label: spec, enabled: true };
      })
    : defaults.sizes.filter((s) => s.enabled);
  const settings = {
    ...defaults,
    sizes,
    format: args.format ?? "jpeg",
    quality: Number(args.quality ?? 90),
    cap: Number(args["max-kb"] || 0),
    fit: args.pad ? "frame" : "cover",
    alpha: !!args.transparent,
    upscale: !!args.enlarge,
    dpi: Number(args.ppi || 0),
    template: args.name || defaults.template,
  };
  if (!valid(settings))
    throw Error("Check size and encoding options. Use --help to see accepted values.");
  const coords = (args.focus || "0.5,0.5").split(",").map(Number);
  if (coords.length !== 2 || coords.some((v) => !Number.isFinite(v) || v < 0 || v > 1))
    throw Error("Focus must be x,y between 0 and 1.");
  if (v.positionals.length > maxPhotos || v.positionals.length * sizes.length > 240)
    throw Error("Split into batches of up to 60 photos and 240 outputs.");
  const used = new Set(),
    files = [];
  let bytes = 0;
  const c = createCanvas(1, 1);
  for (const [index, path] of v.positionals.entries()) {
    const info = await stat(path);
    if (!info.isFile() || info.size > 45000000 || !/\.(jpeg|jpg|png|webp|avif)$/i.test(path))
      throw Error("Choose local JPEG, PNG, WebP or AVIF files up to 45 MB.");
    const buffer = await readFile(path);
    const head = buffer.subarray(0, 12).toString("hex");
    if (
      !head.startsWith("ffd8ff") &&
      !head.startsWith("89504e470d0a1a0a") &&
      !(head.startsWith("52494646") && head.endsWith("57454250")) &&
      !head.endsWith("6674797061766966")
    )
      throw Error("Unsupported photo format.");
    const source = await loadImage(buffer);
    if (source.width * source.height > 55000000) throw Error("Choose photos up to 55 MP.");
    const pic = {
      name: basename(path),
      center: { x: coords[0], y: coords[1] },
      width: source.width,
      height: source.height,
    };
    for (const size of sizes) {
      const item = await renderSize(c, source, pic, size, settings, index, used);
      bytes += item.file.size;
      if (bytes > 175000000) throw Error("Split this batch to keep the archive under 175 MB.");
      files.push(item);
      console.log(
        item.path,
        item.width + "x" + item.height,
        item.file.size + " bytes",
        item.warning,
      );
    }
  }
  const zip = await archive(files);
  await writeFile(args.out, new Uint8Array(await zip.arrayBuffer()), { flag: "wx" });
}
main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
