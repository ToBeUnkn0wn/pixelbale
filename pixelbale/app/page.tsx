import { useMemo, useRef, useState, useEffect } from "react";
import {
  ImagePlus,
  ArrowUpFromLine,
  Bookmark,
  BookmarkCheck,
  LockKeyhole,
  Plus,
  X,
  LoaderCircle,
  Trash2,
  Check,
  RotateCcw,
  Images,
  ChevronRight,
  SlidersHorizontal,
  Save,
  AlertTriangle,
} from "lucide-react";
import {
  Bar,
  Modal,
  Confirm,
  Notice,
  ErrorText,
  errMessage,
  useLocal,
  onSubmit,
} from "../../shared/kit";
import {
  sample,
  builtins,
  defaults,
  valid,
  validProfiles,
  midpoint,
  type Profile,
  type Size,
  type Picture,
  type Settings,
  type Point,
} from "../lib/layout";
import { build, readPicture, maxPhotos, type Progress, type Rendered } from "../lib/render";
import { Studio } from "./Canvas";
import { Controls, Results, EditSize } from "./Controls";
type Dialog = "edit" | "save" | "presets" | "guide" | "clear" | "delete" | null;
const free = (p: Picture) => {
  if (p.thumb.startsWith("blob:")) URL.revokeObjectURL(p.thumb);
};
export default function Page() {
  const [profiles, write, , storage] = useLocal<Profile[]>(
    "pixelbale:presets:v1",
    [],
    validProfiles,
  );
  const [o, update, , configError] = useLocal<Settings>("pixelbale:options:v1", defaults, valid);
  const [images, photos] = useState<Picture[]>([]),
    [selected, show] = useState(0),
    [index, inspect] = useState(0);
  const [dragging, highlight] = useState(false),
    [loading, reading] = useState(""),
    [problem, fail] = useState(""),
    [status, tell] = useState("");
  const [dialog, modal] = useState<Dialog>(null),
    [target, edit] = useState(-1),
    [preset, name] = useState(""),
    [error, alert] = useState("");
  const [done, finished] = useState<{ files: Rendered[]; errors: string[] } | null>(null),
    [progress, report] = useState<Progress | null>(null);
  const controller = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null),
    current = useRef<Picture[]>([]),
    lock = useRef(false);
  const pictures = images.length ? images : [sample],
    safeI = Math.min(index, o.sizes.length - 1),
    safeP = Math.min(pictures.length - 1, selected);
  const [marker, center] = useState<Point>(midpoint);
  const active = images.length ? pictures : [{ ...sample, center: marker }];
  const demo = !images.length;
  const choose = () => input.current?.click();
  const open = (d: Dialog) => {
    alert("");
    modal(d);
  };
  const close = () => open(null);
  const busy = !!progress || !!loading;
  useEffect(() => {
    current.current = images;
  }, [images]);
  useEffect(
    () => () => {
      controller.current?.abort();
      current.current.forEach(free);
    },
    [],
  );
  async function add(files: FileList | File[]) {
    if (!files.length || lock.current || progress || dialog || done) return;
    lock.current = true;
    highlight(false);
    fail("");
    const accepted: Picture[] = [],
      faults: string[] = [];
    try {
      const all = Array.from(files).slice(0, maxPhotos - images.length);
      if (all.length < files.length)
        faults.push("The queue can hold " + maxPhotos + " photos. Extra files were skipped.");
      for (const [i, file] of all.entries()) {
        reading("Reading photo " + (i + 1) + " of " + all.length + "…");
        try {
          accepted.push(await readPicture(file));
        } catch (e) {
          faults.push(file.name + " · " + errMessage(e));
        }
      }
      if (accepted.length) {
        show(images.length);
        photos([...images, ...accepted]);
        tell(accepted.length === 1 ? "Photo added." : "Added " + accepted.length + " photos.");
      }
      if (faults.length)
        fail(
          faults.slice(0, 2).join(" ") +
            (faults.length > 2 ? " " + (faults.length - 2) + " more skipped." : ""),
        );
    } finally {
      lock.current = false;
      reading("");
    }
  }
  useEffect(() => {
    function prevent(e: DragEvent) {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        if (!busy && !dialog && !done) highlight(true);
      }
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget) highlight(false);
    }
    function drop(e: DragEvent) {
      e.preventDefault();
      highlight(false);
      if (e.dataTransfer?.files.length) void add(e.dataTransfer.files);
    }
    function pasted(e: ClipboardEvent) {
      if (e.clipboardData?.files.length && !dialog && !done) {
        e.preventDefault();
        void add(e.clipboardData.files);
      }
    }
    window.addEventListener("dragover", prevent);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", pasted);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", pasted);
    };
  }, [busy, images, dialog, done]);
  function focus(value: Point) {
    if (demo) center(value);
    else photos((prev) => prev.map((img, i) => (i === safeP ? { ...img, center: value } : img)));
  }
  function remove() {
    free(images[safeP]);
    photos(images.filter((_, j) => j !== safeP));
    show(Math.max(0, safeP - 1));
  }
  function newSize(s: Size) {
    const sizes = [...o.sizes];
    if (target === -1) sizes.push(s);
    else sizes[target] = s;
    update({ ...o, sizes });
    inspect(target < 0 ? sizes.length - 1 : target);
    close();
  }
  function save() {
    const next = preset.trim();
    if (
      !next ||
      [...builtins, ...profiles].some((p) => p.name.toLowerCase() === next.toLowerCase())
    ) {
      alert("Choose a new, unique preset name.");
      return;
    }
    if (profiles.length >= 30) {
      alert("You can keep 30 presets. Remove one first.");
      return;
    }
    write([...profiles, { name: next, settings: o }]);
    tell("Preset saved in this browser.");
    close();
  }
  function use(profile: Profile) {
    update(profile.settings);
    inspect(
      Math.max(
        0,
        profile.settings.sizes.findIndex((s) => s.enabled),
      ),
    );
    tell("Applied " + profile.name + ".");
    close();
  }
  async function go() {
    if (busy || lock.current) return;
    const request = new AbortController();
    controller.current = request;
    report({
      name: "Preparing…",
      done: 0,
      total: active.length * o.sizes.filter((s) => s.enabled).length,
    });
    fail("");
    try {
      const out = await build(active, o, request.signal, report);
      finished(out);
    } catch (e) {
      fail(errMessage(e));
    } finally {
      report(null);
      controller.current = null;
    }
  }
  return (
    <>
      <Bar
        name="PixelBale"
        source="https://github.com/ToBeUnkn0wn/pixelbale"
        help={() => open("guide")}
        extra={
          <button className="subtle profiles" onClick={() => open("presets")} aria-label="Presets">
            <Bookmark size={17} />
            <span>Presets</span>
          </button>
        }
      />
      <main className="container">
        <header className="intro">
          <div>
            <h1>
              Batch resize photos<span>.</span>
            </h1>
            <p>Choose several sizes, adjust each crop and download one ZIP.</p>
          </div>
          <div className="actions">
            {!demo && (
              <button
                disabled={busy}
                type="button"
                className="subtle clear"
                onClick={() => open("clear")}
              >
                <Trash2 size={15} />
                Clear
              </button>
            )}
            <input
              hidden
              ref={input}
              multiple
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              aria-label="Photo files"
              onChange={(e) => {
                if (e.target.files?.length) void add(e.target.files);
                e.target.value = "";
              }}
            />
            <button disabled={busy} type="button" className="action add" onClick={choose}>
              <ImagePlus size={21} />
              Add photos
            </button>
          </div>
        </header>
        <ErrorText text={problem || storage || configError} />
        {!!loading && (
          <div role="status" className="reading">
            <LoaderCircle className="spin" size={18} />
            {loading}
          </div>
        )}
        <div className="surface" inert={!!loading}>
          <Studio
            pictures={active}
            selected={safeP}
            show={show}
            index={safeI}
            choose={inspect}
            o={o}
            focus={focus}
            add={choose}
            remove={remove}
          />
          <Controls
            o={o}
            update={update}
            index={safeI}
            inspect={inspect}
            edit={(n) => {
              edit(n);
              open("edit");
            }}
            save={() => {
              name("");
              open("save");
            }}
            go={go}
            pictures={active}
            selected={safeP}
            blocked={busy}
          />
        </div>
        <footer>
          <button className="dropbar" onClick={choose} disabled={busy}>
            <ArrowUpFromLine size={18} />
            Drop photos anywhere, paste or browse
          </button>
          <span>
            <LockKeyhole size={15} />
            Photos stay on this device
          </span>
        </footer>
      </main>
      {dragging && (
        <div className="overlay">
          <div>
            <ImagePlus size={47} />
            <h2>Drop your photos here</h2>
            <p>JPEG, PNG, WebP or AVIF</p>
          </div>
        </div>
      )}
      {dialog === "edit" && (
        <EditSize
          o={o}
          index={target}
          close={close}
          apply={newSize}
          remove={() => {
            update({ ...o, sizes: o.sizes.filter((_, i) => i !== target) });
            inspect(0);
            close();
          }}
        />
      )}
      {dialog === "save" && (
        <Modal title="Save preset" close={close}>
          <form className="form" onSubmit={onSubmit(save)}>
            <p className="explain">
              Save sizes, file naming and export settings in this browser for the next batch.
            </p>
            <label className="field">
              Preset name
              <input
                autoFocus
                maxLength={60}
                placeholder="Summer collection"
                required
                value={preset}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <ErrorText text={error} />
            <div className="buttons end">
              <button type="button" className="action outline" onClick={close}>
                Cancel
              </button>
              <button className="action">
                <Save size={17} />
                Save preset
              </button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === "presets" && (
        <Modal title="Size presets" close={close}>
          <div className="form">
            <p className="explain">
              Apply a preset to this batch. Custom settings and presets stay in this browser.
            </p>
            <div className="profile-list">
              {[...profiles, ...builtins].map((p) => (
                <div key={p.name}>
                  <button className="preset" onClick={() => use(p)}>
                    <b>{p.name}</b>
                    <small>
                      {p.settings.sizes
                        .filter((s) => s.enabled)
                        .map((s) => s.label)
                        .join(", ")}{" "}
                      · {p.settings.format.toUpperCase()}
                    </small>
                  </button>
                  {profiles.includes(p) ? (
                    <button
                      type="button"
                      aria-label={"Remove " + p.name}
                      className="icon-btn"
                      onClick={() => {
                        name(p.name);
                        open("delete");
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  ) : (
                    <ChevronRight size={17} />
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => {
                update(defaults);
                inspect(0);
                close();
              }}
              className="action outline"
            >
              <RotateCcw size={16} />
              Reset all export settings
            </button>
          </div>
        </Modal>
      )}
      {dialog === "delete" && (
        <Confirm
          title="Delete preset?"
          body={"Remove “" + preset + "” from this browser."}
          label="Delete"
          accept={() => write(profiles.filter((p) => p.name !== preset))}
          close={close}
        />
      )}
      {dialog === "clear" && (
        <Confirm
          title="Clear the photo queue?"
          body="This removes previews and focal points. Files on your device stay untouched."
          label="Clear queue"
          close={close}
          accept={() => {
            images.forEach(free);
            photos([]);
            show(0);
            center(midpoint);
            fail("");
          }}
        />
      )}
      {dialog === "guide" && (
        <Modal title="How to prepare a batch" close={close} wide>
          <div className="prose">
            <h3>1. Add your photos</h3>
            <p>
              Drop, paste or choose up to 60 JPEG, PNG, WebP or AVIF photos. Each must be under 45
              MB and 55 megapixels. Your first photo replaces the sample. For animated files, only a
              still image is used.
            </p>
            <h3>2. Check the crops</h3>
            <p>
              Choose sizes in the export panel. Select a size to inspect it. Drag on a photo to keep
              one focal point across all crops. You can also use the arrow keys and Home. Select
              each photo to adjust it separately. Fit with padding keeps the whole image.
            </p>
            <h3>3. Verify actual sizes</h3>
            <p>
              With enlargement off, oversized crops shrink to protect quality. Enable enlargement
              for exact dimensions or use padding to fill the remaining space. Print resolution sets
              JPEG density metadata. Enlarging a photo cannot restore missing detail.
            </p>
            <h3>4. Export</h3>
            <p>
              Set a maximum in decimal KB for JPEG and WebP. PixelBale searches for the highest
              tested quality that fits and flags any misses. PNG is lossless. Use the results to
              download single files or a ZIP with a CSV report. Batches support up to 240 outputs
              and 175 MB of encoded files, subject to available device memory.
            </p>
            <h3>Data and color</h3>
            <p>
              Files are processed locally and cleared on reload. Output is re-encoded by your
              browser. Original EXIF and color profiles are not copied. Check color and resolution
              before printing. The generated mug photo is a reusable example.
            </p>
          </div>
        </Modal>
      )}
      {progress && (
        <Modal title="Exporting images" close={() => controller.current?.abort()}>
          <div className="form">
            <div className="between">
              <span className="export-name">{progress.name}</span>
              <b>
                {progress.done} / {progress.total}
              </b>
            </div>
            <progress value={progress.done} max={Math.max(progress.total, 1)} />
            <div className="buttons end">
              <button className="action outline" onClick={() => controller.current?.abort()}>
                Cancel export
              </button>
            </div>
          </div>
        </Modal>
      )}
      {done && <Results output={done} close={() => finished(null)} />}
      <Notice text={status} clear={() => tell("")} />
    </>
  );
}
