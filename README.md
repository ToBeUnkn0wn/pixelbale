# PixelBale

[Open PixelBale](https://pixelbale.pages.dev/) · [Batch command](#command-line) · [Local development](#development)

Take a batch of product photos, choose a focal point for each one, and generate several crops in one pass. Download individual images or an organized ZIP with actual sizes and a CSV report. The browser version processes photos on your device.

![Product photo with editable focal point and previews of four aspect ratios](pixelbale/public/preview.jpg)

## A shop listing workflow

1. Drop photos anywhere, paste an image, or try the sample. The first real photo replaces the example.
2. Pick the output sizes. Add custom dimensions in pixels, inches or centimeters. Choose *Crop to fill* or *Fit with padding*.
3. Select a photo and drag the focal point over the product. You can use the arrow keys, Shift for larger steps or Home to center. Click the thumbnails to inspect the result.
4. Set the format. The advanced section has file-size targets, a filename pattern, output folders, enlargement and JPEG density. Save the configuration as a preset.
5. Export. Check the warnings before downloading the ZIP. A report links each output to its dimensions, byte count and encoder setting.

## Command line

Use Node 24 or newer with dependencies installed by `npm ci`. The CLI uses a native canvas adapter with the same crop calculations and packaging code as the app.

```sh
node pixelbale/cli.mjs pixelbale/public/studio-mug.jpg --max-kb 90 --ppi 300 --out shop.zip
node pixelbale/cli.mjs item1.jpg item2.jpg --size 1080x1080 --size 1080x1350 --focus 0.4,0.5 --format webp --out listings.zip
node pixelbale/cli.mjs poster.png --pad --size 2400x3000 --ppi 300 --out prints.zip
node pixelbale/cli.mjs --help
```

The ZIP path must be new. An existing ZIP will be preserved. The CLI only accepts local raster files. A browser and the CLI can produce different compressed sizes.

## Limits and privacy

- The website serves static files and a reusable AI-generated mug photograph. Picked files stay local. Refreshing clears the queue. Settings and saved presets use browser storage.
- A batch supports up to 60 photos, 12 size definitions, 240 outputs and 175 MB of encoded files. Actual capacity depends on available device memory. Try a smaller batch if you run out.
- Sizes range from 32 to 8,192 pixels per side, up to 24 megapixels per output. For source files, use JPEG, PNG, WebP or AVIF up to 45 MB and 55 megapixels. Format support varies by browser. Animated inputs yield a still frame.
- Without enlargement, cropped outputs shrink if the original is too small. Padding maintains the requested canvas size. JPEG density metadata changes the indicated print size. It cannot create extra detail.
- JPEG and WebP targets use 1,000 bytes per KB. The encoder searches quality settings down to 25% and flags anything still too large. PNG is lossless. The browser re-encodes images and does not copy EXIF or source color profiles. Verify print color in a color-managed workflow.

## Development

```sh
npm ci
npm test
npm run typecheck
npm run dev
```

`npm run build` creates `deploy/pixelbale/public` for static hosting. To use another canonical domain, set `base` in `scripts/build.mjs`. Tests cover geometry, compressed file budgets, real JPEG/PNG/WebP decoding, density, transparent padding, duplicate names, ZIP contents and using a local file with network calls disabled.

MIT. See [third-party notices](THIRD_PARTY_NOTICES.txt) and the font licenses under `pixelbale/public/fonts`.