import test from "node:test";
import assert from "node:assert/strict";
import { installDOM } from "../../scripts/dom.mjs";
import { loadImage, createCanvas } from "@napi-rs/canvas";
import { readFile } from "node:fs/promises";
const dom = installDOM();
const { createElement } = await import("react");
const { render, screen, fireEvent, cleanup, within } = await import("@testing-library/react");
const { default: App } = await import("../app/page.tsx");
const button = (name) => screen.getByRole("button", { name });
const setup = () => render(createElement(App));
const bytes = await readFile(new URL("../public/studio-mug.jpg", import.meta.url));
const create = document.createElement.bind(document);
const nativeFetch = globalThis.fetch;
globalThis.createImageBitmap = async (b) => {
  const img = await loadImage(Buffer.from(await b.arrayBuffer()));
  img.close = () => {};
  return img;
};
document.createElement = (name, opts) =>
  name === "canvas" ? createCanvas(1, 1) : create(name, opts);
test.afterEach(() => {
  cleanup();
  localStorage.clear();
  globalThis.fetch = nativeFetch;
});
test.after(() => dom.window.close());
test("Choose sizes and save a custom preset", () => {
  setup();
  fireEvent.click(screen.getByLabelText("Include Landscape"));
  assert.ok(button("Export 2 images"));
  fireEvent.click(button("Save preset"));
  fireEvent.change(screen.getByLabelText("Preset name"), { target: { value: "Shop crop" } });
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save preset" }));
  cleanup();
  setup();
  assert.ok(button("Export 2 images"));
  fireEvent.click(button("Presets"));
  assert.ok(screen.getByText("Shop crop"));
});
test("Add a custom size and use arrow keys to adjust the focal point", () => {
  setup();
  fireEvent.click(button("Add size"));
  fireEvent.change(screen.getByLabelText("Size name"), { target: { value: "Custom square" } });
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add size" }));
  assert.ok(screen.getByLabelText("Include Custom square"));
  fireEvent.keyDown(screen.getByRole("group", { name: /Move the focal point/ }), {
    key: "ArrowRight",
  });
  assert.ok(button("Export 4 images"));
});
test("A real local file replaces the example, and export performs no network lookups", async () => {
  setup();
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw Error("No upload expected");
  };
  fireEvent.change(screen.getByLabelText("Photo files"), {
    target: { files: [new File([bytes], "ceramic.jpg", { type: "image/jpeg" })] },
  });
  await screen.findByText("ceramic.jpg", {}, { timeout: 5000 });
  assert.equal(screen.queryByText("Sample"), null);
  fireEvent.click(button("Export 3 images"));
  assert.ok(await screen.findByText("3 files ready", {}, { timeout: 12000 }));
  assert.equal(calls, 0);
  assert.ok(button("Download ZIP"));
  assert.ok(screen.getByText("Square/ceramic-Square.jpg"));
});
