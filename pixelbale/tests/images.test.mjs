import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { unzipSync, strFromU8 } from "fflate";
import {
  geometry,
  sample,
  defaults,
  valid,
  validProfiles,
  builtins,
  toPixels,
  nameFor,
  aspect,
  fitBytes,
  safeName,
  densityJPEG,
} from "../lib/layout.ts";
import { renderSize, archive } from "../lib/render.ts";
const photo = await loadImage(fileURLToPath(new URL("../public/studio-mug.jpg", import.meta.url)));
const [square, portrait, landscape, story] = defaults.sizes;
test("Crop matches preview for central and edge focus", () => {
  const g = geometry(sample, square, defaults);
  assert.equal(g.sw, 1024);
  assert.equal(g.sx, 256);
  assert.equal(geometry({ ...sample, center: { x: 0, y: 0.5 } }, square, defaults).sx, 0);
  assert.equal(geometry({ ...sample, center: { x: 1, y: 0.5 } }, square, defaults).sx, 512);
  assert.equal(aspect(portrait), "4:5");
});
test("Bounds hold over landscape, near-square and tall sources", () => {
  for (const width of [30, 133, 1023, 4500])
    for (const height of [32, 699, 2380])
      for (const x of [0, 0.37, 1])
        for (const size of defaults.sizes)
          for (const fit of ["cover", "frame"]) {
            const g = geometry({ width, height, center: { x, y: 1 - x } }, size, {
              ...defaults,
              fit,
            });
            assert.ok(
              g.sx >= 0 &&
                g.sy >= 0 &&
                g.sx + g.sw <= width + 0.00001 &&
                g.sy + g.sh <= height + 0.00001,
            );
            assert.ok(g.dx >= 0 && g.dy >= 0 && g.dw <= g.width && g.dh <= g.height);
            assert.ok(g.scale <= 1.00001);
          }
});
test("Small sources are flagged and padding preserves full canvas dimensions", () => {
  assert.equal(geometry(sample, story, defaults).width, 576);
  const padded = geometry(sample, story, { ...defaults, fit: "frame" });
  assert.equal(padded.height, 1920);
  assert.ok(padded.dy > 0);
  assert.equal(geometry(sample, story, { ...defaults, upscale: true }).enlarged, true);
  assert.deepEqual(toPixels(8, 10, 300, "in"), { width: 2400, height: 3000 });
  assert.deepEqual(toPixels(21, 29.7, 300, "cm"), { width: 2480, height: 3508 });
});
test("Profile validation and duplicate filenames", () => {
  assert.ok(validProfiles(builtins));
  assert.equal(valid({ ...defaults, quality: 400 }), false);
  assert.ok(!safeName("../product / draft").includes("/"));
  assert.match(safeName("CON"), /image-CON/);
  const used = new Set();
  assert.equal(nameFor(sample, square, defaults, 0, square, used), "Square/studio-mug-Square.jpg");
  assert.equal(
    nameFor(sample, square, defaults, 1, square, used),
    "Square/studio-mug-Square-2.jpg",
  );
});
test("Compression chooses the highest fitting tested quality and flags misses", async () => {
  const run = (q) => Promise.resolve({ size: q * 100 });
  assert.equal((await fitBytes(run, 95, 7860)).quality, 78);
  assert.equal((await fitBytes(run, 95, 1200)).hits, false);
  assert.equal((await fitBytes(run, 95, 0)).quality, 95);
});
test("Actual product photo in all output formats decodes to exact dimensions", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const item = await renderSize(
      createCanvas(1, 1),
      photo,
      sample,
      square,
      { ...defaults, format },
      0,
      new Set(),
    );
    const file = await loadImage(Buffer.from(await item.file.arrayBuffer()));
    assert.equal(file.width, 1000);
    assert.equal(file.height, 1000);
    assert.equal(item.file.type, "image/" + format);
  }
});
test("Density tag, file budget and archive contents", async () => {
  const files = [],
    seen = new Set();
  for (const s of [square, portrait, landscape]) {
    const item = await renderSize(
      createCanvas(1, 1),
      photo,
      sample,
      s,
      { ...defaults, dpi: 300, cap: 90 },
      0,
      seen,
    );
    files.push(item);
    assert.ok(item.file.size <= 90000);
    assert.equal(item.warning, "");
    const raw = new Uint8Array(await item.file.arrayBuffer());
    assert.equal(raw[13], 1);
    assert.equal(raw[14] * 256 + raw[15], 300);
    assert.equal(raw[16] * 256 + raw[17], 300);
    assert.equal(densityJPEG(raw, 96).length, raw.length);
  }
  const bytes = unzipSync(new Uint8Array(await (await archive(files)).arrayBuffer()));
  assert.equal(Object.keys(bytes).length, 4);
  assert.match(strFromU8(bytes["export-report.csv"]), /1000x1000/);
  assert.ok(bytes["Portrait/studio-mug-Portrait.jpg"].length > 1000);
});
test("PNG padding can preserve transparency", async () => {
  const item = await renderSize(
    createCanvas(1, 1),
    photo,
    sample,
    square,
    { ...defaults, fit: "frame", alpha: true, format: "png" },
    0,
    new Set(),
  );
  const img = await loadImage(Buffer.from(await item.file.arrayBuffer()));
  const c = createCanvas(1000, 1000),
    ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  assert.equal(ctx.getImageData(1, 1, 1, 1).data[3], 0);
  assert.equal(ctx.getImageData(500, 500, 1, 1).data[3], 255);
});
