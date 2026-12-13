import { useState, useRef, useId, type PointerEvent, type KeyboardEvent } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Focus,
  Crosshair,
  Plus,
  RotateCcw,
  Trash2,
  X,
  Crop,
  Maximize2,
} from "lucide-react";
import {
  geometry,
  clamp,
  midpoint,
  aspect,
  type Picture,
  type Settings,
  type Point,
  type Size,
} from "../lib/layout";
type ViewProps = {
  pic: Picture;
  size: Size;
  o: Settings;
  focus?: (p: Point) => void;
  small?: boolean;
  final?: boolean;
};
export function ImageView({ pic, size, o, focus, small = false, final = false }: ViewProps) {
  const clip = "crop-" + useId().replace(/[^\w-]/g, "");
  const g = geometry(pic, size, o),
    stage = useRef<SVGSVGElement>(null);
  const box = o.fit === "cover" && !small && !final;
  const w = box ? pic.width : g.width,
    h = box ? pic.height : g.height;
  const unit = Math.max(w, h) / 680;
  function pointer(event: PointerEvent<SVGSVGElement>) {
    if (!box || !focus || !stage.current) return;
    const matrix = stage.current.getScreenCTM();
    if (!matrix) return;
    const place = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    focus({ x: clamp(place.x / w, 0, 1), y: clamp(place.y / h, 0, 1) });
  }
  function keys(e: KeyboardEvent<SVGSVGElement>) {
    if (!focus || !box) return;
    const d = e.shiftKey ? 0.1 : 0.025;
    if (!["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home"].includes(e.key)) return;
    e.preventDefault();
    focus(
      e.key === "Home"
        ? midpoint
        : {
            x: clamp(
              pic.center.x + (e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0),
              0,
              1,
            ),
            y: clamp(
              pic.center.y + (e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0),
              0,
              1,
            ),
          },
    );
  }
  const x = g.sx,
    y = g.sy,
    X = g.sx + g.sw,
    Y = g.sy + g.sh,
    handle = Math.min(19 * unit, g.sw / 3, g.sh / 3);
  const interactive = !!focus && box;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={small ? "mini" : interactive ? "picture interactive" : "picture"}
      ref={stage}
      viewBox={"0 0 " + w + " " + h}
      width={w}
      height={h}
      role={interactive ? "group" : "img"}
      aria-hidden={small || undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? "Move the focal point with arrow keys. Home centers the image."
          : size.label + " preview"
      }
      onPointerDown={(e) => {
        if (!interactive) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointer(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pointer(e);
      }}
      onKeyDown={keys}
      onDoubleClick={() => focus?.(midpoint)}
    >
      {(!o.alpha || o.format === "jpeg") && <rect width={w} height={h} fill={o.background} />}
      <defs>
        <clipPath id={clip}>
          <rect x="0" y="0" width={w} height={h} />
        </clipPath>
      </defs>
      <image
        clipPath={"url(#" + clip + ")"}
        href={pic.thumb}
        x={box ? 0 : g.dx - g.sx * g.scale}
        y={box ? 0 : g.dy - g.sy * g.scale}
        width={box ? w : pic.width * g.scale}
        height={box ? h : pic.height * g.scale}
        preserveAspectRatio="none"
      />
      {box && (
        <>
          <path
            d={`M0 0H${w}V${h}H0Z M${x} ${y}H${X}V${Y}H${x}Z`}
            fillRule="evenodd"
            fill="#151023"
            opacity=".5"
          />
          <rect
            x={x}
            y={y}
            width={g.sw}
            height={g.sh}
            fill="none"
            stroke="white"
            strokeWidth={2 * unit}
          />
          <path
            className="grid-lines"
            d={`M${x + g.sw / 3} ${y}V${Y} M${x + (g.sw * 2) / 3} ${y}V${Y} M${x} ${y + g.sh / 3}H${X} M${x} ${y + (2 * g.sh) / 3}H${X}`}
            fill="none"
            stroke="#fff"
            strokeWidth={unit}
          />
          <path
            d={`M${x} ${y + handle}V${y + 2 * unit}H${x + handle} M${X - handle} ${y + 2 * unit}H${X}V${y + handle} M${X} ${Y - handle}V${Y - 2 * unit}H${X - handle} M${x + handle} ${Y - 2 * unit}H${x}V${Y - handle}`}
            fill="none"
            stroke="white"
            strokeWidth={5 * unit}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform={`translate(${pic.center.x * w},${pic.center.y * h}) scale(${unit})`}>
            <circle r="13" fill="#1d162d55" stroke="#fff" strokeWidth="2" />
            <circle r="4" fill="white" />
          </g>
        </>
      )}
    </svg>
  );
}
type Props = {
  pictures: Picture[];
  selected: number;
  show: (n: number) => void;
  index: number;
  choose: (n: number) => void;
  o: Settings;
  focus: (p: Point) => void;
  add: () => void;
  remove: () => void;
};
export function Studio({ pictures, selected, show, index, choose, o, focus, add, remove }: Props) {
  const [peek, look] = useState(false);
  const pic = pictures[selected],
    size = o.sizes[index] || o.sizes[0],
    g = geometry(pic, size, o);
  const isDemo = pic.id === "sample";
  return (
    <section className="studio">
      <div className="studio-top between">
        <div className="file-name">
          <b>{pic.name}</b>
          {isDemo && <span>Sample</span>}
        </div>
        <div className="flex">
          <span className="meta">
            {pic.width} × {pic.height}
          </span>
          {!isDemo && (
            <button
              className="icon-btn"
              aria-label="Remove selected photo"
              title="Remove this photo"
              onClick={remove}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="stage">
        <ImageView pic={pic} size={size} o={o} focus={focus} final={peek} />
        <div className="size-label">
          <Crop size={14} />
          {size.label} · {aspect(size)}
        </div>
        {o.fit === "cover" && (
          <button className="see" aria-pressed={peek} onClick={() => look(!peek)}>
            <Maximize2 size={14} />
            {peek ? "Edit crop" : "Preview"}
          </button>
        )}
      </div>
      <div className="hint">
        {o.fit === "cover" ? (
          <>
            <span>
              <Crosshair size={16} />
              {peek ? "Showing the finished crop" : "Drag the focal point to adjust all sizes"}
            </span>
            <button
              onClick={() => {
                focus(midpoint);
                look(false);
              }}
            >
              <RotateCcw size={14} />
              Center
            </button>
          </>
        ) : (
          <span>
            <Focus size={16} />
            Full photo with a padded background
          </span>
        )}
      </div>
      <div className="view-title between">
        <h2>Crop previews</h2>
        <span>{o.sizes.filter((s) => s.enabled).length} sizes selected</span>
      </div>
      <div className="tiles">
        {o.sizes.map((s, i) => {
          const d = geometry(pic, s, o);
          return (
            <button
              key={i}
              className="tile"
              aria-pressed={i === index}
              onClick={() => {
                choose(i);
                look(false);
              }}
              title={"Preview " + s.label}
            >
              <span className="tile-img">
                <ImageView small pic={pic} size={s} o={o} />
              </span>
              <b>{s.label}</b>
              <small>
                {d.width} × {d.height}
              </small>
            </button>
          );
        })}
      </div>
      {(g.smaller || g.enlarged) && (
        <p className="attention">
          {g.smaller
            ? "This crop would enlarge the original. The export will be " +
              g.width +
              " × " +
              g.height +
              " px with enlargement off."
            : "This crop is enlarged. Check fine details before printing."}
        </p>
      )}
      {!isDemo && (
        <>
          <div className="view-title queue between">
            <h2>Your photos · {pictures.length}</h2>
            <button className="subtle" onClick={add}>
              <Plus size={16} />
              Add
            </button>
          </div>
          <div className="rail">
            {pictures.map((p, i) => (
              <button
                key={p.id}
                aria-label={"Select " + p.name}
                aria-pressed={i === selected}
                onClick={() => {
                  look(false);
                  show(i);
                }}
              >
                <img src={p.thumb} alt={p.name} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
