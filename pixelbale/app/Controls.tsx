import { useState } from "react";
import {
  Check,
  X,
  Plus,
  ArrowDownToLine,
  Bookmark,
  ChevronDown,
  SlidersHorizontal,
  Crop,
  Frame,
  Pencil,
  Trash2,
  Download,
  Files,
  FolderArchive,
  AlertTriangle,
  LoaderCircle,
  SquarePen,
} from "lucide-react";
import {
  Modal,
  ErrorText,
  bytes,
  saveFile,
  onSubmit,
  errMessage,
  dayString,
} from "../../shared/kit";
import {
  kinds,
  geometry,
  isSize,
  aspect,
  toPixels,
  nameFor,
  valid,
  type Settings,
  type Type,
  type Size,
  type Picture,
} from "../lib/layout";
import { archive, type Rendered } from "../lib/render";
type Panel = {
  o: Settings;
  update: (next: Settings) => void;
  index: number;
  inspect: (n: number) => void;
  edit: (i: number) => void;
  save: () => void;
  go: () => void;
  pictures: Picture[];
  selected: number;
  blocked: boolean;
};
export function Controls({
  o,
  update,
  index,
  inspect,
  edit,
  save,
  go,
  pictures,
  selected,
  blocked,
}: Panel) {
  const [expanded, toggle] = useState(false);
  const enabled = o.sizes.filter((s) => s.enabled),
    total = enabled.length * pictures.length;
  const pic = pictures[selected],
    s = enabled[0] || o.sizes[0];
  const file = nameFor(pic, s, o, selected, geometry(pic, s, o), new Set());
  const demo = pictures[0].id === "sample";
  const patch = (next: Partial<Settings>) => update({ ...o, ...next });
  return (
    <section className="config">
      <div className="between cfg-head">
        <h2>Export sizes</h2>
        <button
          className="smallbtn"
          type="button"
          disabled={o.sizes.length >= 12}
          onClick={() => edit(-1)}
        >
          <Plus size={16} />
          Add size
        </button>
      </div>
      <div className="sizes">
        {o.sizes.map((v, i) => {
          return (
            <div className={"size-row" + (i === index ? " viewing" : "")} key={i}>
              <input
                aria-label={"Include " + v.label}
                type="checkbox"
                checked={v.enabled}
                onChange={(e) => {
                  patch({
                    sizes: o.sizes.map((s, j) =>
                      i === j ? { ...s, enabled: e.target.checked } : s,
                    ),
                  });
                  if (e.target.checked) inspect(i);
                }}
              />
              <button
                className="size"
                type="button"
                aria-pressed={index === i}
                onClick={() => inspect(i)}
              >
                <span className="label">
                  {v.label}
                  <small>{aspect(v)}</small>
                </span>
                <span className="size-dim">
                  {v.width} × {v.height}
                </span>
              </button>
              <button
                className="icon-btn"
                aria-label={"Edit " + v.label}
                title="Edit dimensions"
                onClick={() => edit(i)}
              >
                <Pencil size={15} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="option">
        <h3>Fit</h3>
        <div className="select-fit">
          <button aria-pressed={o.fit === "cover"} onClick={() => patch({ fit: "cover" })}>
            <Crop size={16} />
            Crop to fill
          </button>
          <button aria-pressed={o.fit === "frame"} onClick={() => patch({ fit: "frame" })}>
            <Frame size={16} />
            Fit with padding
          </button>
        </div>
      </div>
      {o.fit === "frame" && (
        <div className="fill between">
          <label className="check">
            <input
              type="color"
              aria-label="Background color"
              value={o.background}
              disabled={o.alpha && o.format !== "jpeg"}
              onChange={(e) => patch({ background: e.target.value })}
            />
            Background
          </label>
          {o.format !== "jpeg" && (
            <label className="check">
              <input
                type="checkbox"
                checked={o.alpha}
                onChange={(e) => patch({ alpha: e.target.checked })}
              />
              Transparent
            </label>
          )}
        </div>
      )}
      <div className="encoding">
        <label className="field">
          Format
          <select value={o.format} onChange={(e) => patch({ format: e.target.value as Type })}>
            {Object.entries(kinds).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {o.format !== "png" ? (
          <label className="field">
            <span className="between">
              Quality <b>{o.quality}%</b>
            </span>
            <input
              type="range"
              min={25}
              max={100}
              step={1}
              value={o.quality}
              onChange={(e) => patch({ quality: Number(e.target.value) })}
            />
          </label>
        ) : (
          <div className="png-help">
            Lossless output
            <br />
            <small>File size varies by photo</small>
          </div>
        )}
      </div>
      <button
        className="more"
        type="button"
        onClick={() => toggle(!expanded)}
        aria-expanded={expanded}
      >
        <SlidersHorizontal size={16} />
        Size limit, naming &amp; more
        <ChevronDown size={16} />
      </button>
      {expanded && (
        <div className="advanced form">
          {o.format !== "png" && (
            <label className="field">
              Target maximum per file (KB)
              <input
                type="number"
                value={o.cap || ""}
                placeholder="No limit"
                inputMode="numeric"
                min={1}
                max={50000}
                onChange={(e) =>
                  patch({ cap: Math.min(50000, Math.max(0, Math.floor(+e.target.value))) })
                }
              />
              <small>
                We’ll try lower quality down to 25% and flag files still over your target.
              </small>
            </label>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={o.upscale}
              onChange={(e) => patch({ upscale: e.target.checked })}
            />
            Allow enlargement to exact dimensions
          </label>
          {o.format === "jpeg" && (
            <label className="field">
              Print resolution
              <select value={o.dpi} onChange={(e) => patch({ dpi: Number(e.target.value) })}>
                {[0, 72, 96, 150, 300, 600].map((v) => (
                  <option key={v} value={v}>
                    {v ? v + " pixels per inch" : "Browser default"}
                  </option>
                ))}
              </select>
              <small>This sets JPEG density metadata. Pixel dimensions stay the same.</small>
            </label>
          )}
          {o.fit === "cover" &&
            (o.format === "jpeg" ? (
              <label className="check">
                <input
                  type="color"
                  value={o.background}
                  aria-label="Background fill"
                  onChange={(e) => patch({ background: e.target.value })}
                />
                Fill transparent areas
              </label>
            ) : (
              <label className="check">
                <input
                  type="checkbox"
                  checked={o.alpha}
                  onChange={(e) => patch({ alpha: e.target.checked })}
                />
                Preserve transparent areas
              </label>
            ))}
          <label className="field">
            File name pattern
            <input
              type="text"
              maxLength={90}
              value={o.template}
              placeholder="{name}-{size}"
              onChange={(e) => patch({ template: e.target.value })}
            />
            <small>{"Use {name}, {size}, {index}, {width} and {height}."}</small>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={o.folders}
              onChange={(e) => patch({ folders: e.target.checked })}
            />
            Put each size in a separate folder
          </label>
          <code className="filename">{file}</code>
        </div>
      )}
      <div className="bottom">
        <div className="math">
          <span>
            {pictures.length} {demo ? "sample" : pictures.length === 1 ? "photo" : "photos"} ×{" "}
            {enabled.length} {enabled.length === 1 ? "size" : "sizes"}
          </span>
          <button className="smallbtn" type="button" onClick={save} disabled={!enabled.length}>
            <Bookmark size={15} />
            Save preset
          </button>
        </div>
        <button
          className="action make"
          onClick={go}
          disabled={!total || total > 240 || blocked || !valid(o)}
        >
          <FolderArchive size={20} />
          {total ? "Export " + total + (total === 1 ? " image" : " images") : "Select a size"}
        </button>
        {total > 240 && <p className="attention">Choose 240 outputs or fewer per batch.</p>}
      </div>
    </section>
  );
}
export function EditSize({
  o,
  index,
  apply,
  remove,
  close,
}: {
  o: Settings;
  index: number;
  apply: (s: Size) => void;
  remove: () => void;
  close: () => void;
}) {
  const curr = o.sizes[index];
  const [label, name] = useState(curr?.label ?? ""),
    [width, w] = useState(String(curr?.width || 1200)),
    [height, h] = useState(String(curr?.height || 1200)),
    [unit, change] = useState("px"),
    [dpi, res] = useState(300),
    [error, fail] = useState("");
  const px = toPixels(Number(width), Number(height), dpi, unit);
  function save() {
    const size = { ...px, label: label.trim(), enabled: curr?.enabled ?? true };
    if (!isSize(size)) {
      fail("Name the size and choose 32–8,192 pixels per side, up to 24 megapixels.");
      return;
    }
    if (o.sizes.some((s, i) => i !== index && s.label.toLowerCase() === size.label.toLowerCase())) {
      fail("Give each size a unique name.");
      return;
    }
    apply(size);
  }
  return (
    <Modal title={curr ? "Edit export size" : "Add export size"} close={close}>
      <form className="form" onSubmit={onSubmit(save)}>
        <label className="field">
          Size name
          <input
            autoFocus
            required
            value={label}
            maxLength={36}
            onChange={(e) => name(e.target.value)}
            placeholder="Product card"
          />
        </label>
        <div className="field-row">
          <label className="field">
            Units
            <select
              value={unit}
              onChange={(e) => {
                const next = e.target.value;
                const c = next === "px" ? 1 : next === "in" ? dpi : dpi / 2.54;
                w(String(Number((px.width / c).toFixed(3))));
                h(String(Number((px.height / c).toFixed(3))));
                change(next);
              }}
            >
              <option value="px">Pixels</option>
              <option value="in">Inches</option>
              <option value="cm">Centimeters</option>
            </select>
          </label>
          {unit !== "px" && (
            <label className="field">
              Pixels per inch
              <select value={dpi} onChange={(e) => res(Number(e.target.value))}>
                {[72, 96, 150, 300, 600].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="field-row">
          <label className="field">
            Width
            <input
              required
              type="number"
              step={unit === "px" ? 1 : "any"}
              min={unit === "px" ? 32 : 0.01}
              value={width}
              onChange={(e) => w(e.target.value)}
            />
          </label>
          <label className="field">
            Height
            <input
              required
              type="number"
              min={unit === "px" ? 32 : 0.01}
              step={unit === "px" ? 1 : "any"}
              value={height}
              onChange={(e) => h(e.target.value)}
            />
          </label>
        </div>
        <p className="explain">
          {px.width} × {px.height} pixels
          {unit !== "px"
            ? ". To set the density tag on JPEGs, choose the same print resolution under more settings."
            : ""}
        </p>
        <ErrorText text={error} />
        <div className="buttons end">
          {curr && o.sizes.length > 1 && (
            <button className="subtle delete" type="button" onClick={remove}>
              <Trash2 size={16} />
              Delete
            </button>
          )}
          <button type="button" className="action outline" onClick={close}>
            Cancel
          </button>
          <button className="action">{curr ? "Save changes" : "Add size"}</button>
        </div>
      </form>
    </Modal>
  );
}
export function Results({
  output,
  close,
}: {
  output: { files: Rendered[]; errors: string[] };
  close: () => void;
}) {
  const [busy, lock] = useState(false),
    [error, fail] = useState("");
  const { files, errors } = output;
  const size = files.reduce((n, x) => n + x.file.size, 0);
  async function download() {
    lock(true);
    fail("");
    try {
      const zip = await archive(files);
      saveFile("pixelbale-" + dayString() + ".zip", zip);
    } catch (e) {
      fail(errMessage(e));
    } finally {
      lock(false);
    }
  }
  return (
    <Modal
      title={
        files.length
          ? files.length + " " + (files.length === 1 ? "file" : "files") + " ready"
          : "Export needs attention"
      }
      close={() => {
        if (!busy) close();
      }}
      wide
    >
      <div className="form">
        {!!files.length && (
          <div className="between">
            <span>
              {bytes(size)} · {files.filter((f) => f.warning).length} flagged
            </span>
            <button className="action" onClick={download} disabled={busy}>
              {busy ? <LoaderCircle size={17} className="spin" /> : <FolderArchive size={17} />}
              {busy ? "Packing…" : "Download ZIP"}
            </button>
          </div>
        )}
        <ErrorText text={error} />
        {errors.map((err, i) => (
          <ErrorText key={i} text={err} />
        ))}
        <div className="file-results">
          {files.map((f) => (
            <div key={f.path}>
              <div>
                <b>{f.path}</b>
                <small>
                  {f.width} × {f.height} · {bytes(f.file.size)}
                  {f.file.type === "image/png" ? "" : " · " + f.quality + "% quality"}
                </small>
                {f.warning && (
                  <span className="flagged">
                    <AlertTriangle size={14} />
                    {f.warning}
                  </span>
                )}
              </div>
              <button
                className="icon-btn"
                aria-label={"Download " + f.path}
                onClick={() => saveFile(f.path.split("/").pop()!, f.file)}
              >
                <Download size={18} />
              </button>
            </div>
          ))}
        </div>
        {!!files.length && (
          <small>The ZIP includes a CSV with final dimensions, byte counts and any warnings.</small>
        )}
      </div>
    </Modal>
  );
}
