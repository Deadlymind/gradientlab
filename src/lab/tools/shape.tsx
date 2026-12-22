"use client";
import { Dices, Plus, Trash2 } from "lucide-react";
import { type CSSProperties, useRef } from "react";
import { CLIP_PRESETS, type ClipDesign, type ClipPoint, type RadiusDesign, type ShapeDesign, clipCss, radiusCss } from "@/engine/designs";
import { gradientCss, uid } from "@/engine/gradient";
import { randomBlob } from "@/engine/random";
import { t } from "@/i18n";
import { Lamp } from "@/ui/Lamp";
import { Segmented } from "@/ui/Segmented";
import { NumberField, Slider, Toggle } from "@/ui/fields";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { Group, LongSlider, Op, useNextFocus } from "../parts";

const MAX_POINTS = 40;
const CORNERS = [
  { key: "tl", label: "Top left" },
  { key: "tr", label: "Top right" },
  { key: "br", label: "Bottom right" },
  { key: "bl", label: "Bottom left" },
] as const;
const EDGES = [
  { key: "top", label: "Top edge handle", name: "Up" },
  { key: "right", label: "Right edge handle", name: "Right" },
  { key: "bottom", label: "Bottom edge handle", name: "Down" },
  { key: "left", label: "Left edge handle", name: "Left" },
] as const;

function useShape() {
  const { state, change, part, setPart } = useLab();
  const { shape } = state;
  const edit = (next: (shape: ShapeDesign) => ShapeDesign, label?: string) => change((now) => ({ ...now, shape: next(now.shape) }), label);
  const setRadius = (next: Partial<RadiusDesign>, label?: string) => edit((now) => ({ ...now, radius: { ...now.radius, ...next } }), label);
  const setClip = (next: Partial<ClipDesign>, label?: string) => edit((now) => ({ ...now, clip: { ...now.clip, ...next } }), label);
  const setPoint = (id: string, next: Partial<ClipPoint>) => edit((now) => ({ ...now, clip: { ...now.clip, points: now.clip.points.map((one) => (one.id === id ? { ...one, ...next } : one)) } }), `point-${id}`);
  /** A new corner in the middle of the edge that starts at this one. */
  const addPoint = (after: number) => {
    const { points } = shape.clip;
    const [a, b] = [points[after], points[(after + 1) % points.length]];
    const point = { id: uid(), x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
    setClip({ points: points.toSpliced(after + 1, 0, point) });
    setPart(point.id);
  };
  const removePoint = (id: string) => {
    const { points } = shape.clip;
    const at = points.findIndex((one) => one.id === id);
    if (points.length <= 3 || at < 0) return;
    setClip({ points: points.filter((one) => one.id !== id) });
    setPart((points[at + 1] ?? points[at - 1]).id);
  };
  return { shape, part, setPart, edit, setRadius, setClip, setPoint, addPoint, removePoint };
}

/** All corners at once while they are linked. */
const corner = (radius: RadiusDesign, key: (typeof CORNERS)[number]["key"], value: number): Partial<RadiusDesign> => (radius.linked ? { tl: value, tr: value, br: value, bl: value } : { [key]: value });

export function ShapeStage() {
  useLocale();
  const { state } = useLab();
  const { shape, part, setPart, setRadius, setClip, setPoint, addPoint, removePoint } = useShape();
  const { radius, clip } = shape;
  const box = useRef<HTMLDivElement>(null);
  const focusNext = useNextFocus(box, ".lamp[data-selected]");
  const fill: CSSProperties = { backgroundColor: "#5b2bff", backgroundImage: gradientCss(state.gradient) };
  return (
    <div className="scene shape-scene">
      <div ref={box} className="shape-box">
        {shape.mode === "clip" ? <div className="shape-ghost" style={fill} /> : null}
        <div className="shape-fill" data-preview="shape" style={{ ...fill, ...(shape.mode === "radius" ? { borderRadius: radiusCss(radius) } : { clipPath: clipCss(clip) }) }} />
        {shape.mode === "radius" && radius.mode === "blob"
          ? EDGES.map(({ key, label }) => {
              const level = key === "top" || key === "bottom";
              return <Lamp key={key} className="small" name={t(label)} color="#ffffff" x={level ? radius[key] : key === "right" ? 100 : 0} y={level ? (key === "bottom" ? 100 : 0) : radius[key]} onMove={(x, y) => setRadius({ [key]: Math.round(level ? x : y) }, `edge-${key}`)} />;
            })
          : null}
        {shape.mode === "clip" && clip.type === "polygon" ? (
          <>
            {clip.points.length < MAX_POINTS
              ? clip.points.map((point, i) => {
                  const next = clip.points[(i + 1) % clip.points.length];
                  return (
                    <button key={point.id} type="button" tabIndex={-1} className="more" style={{ left: `${(point.x + next.x) / 2}%`, top: `${(point.y + next.y) / 2}%` }} aria-label={t("Add a point after point {index}", { index: i + 1 })} title={t("Add point")} onClick={() => addPoint(i)}>
                      <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
                    </button>
                  );
                })
              : null}
            {clip.points.map((point, i) => (
              <Lamp
                key={point.id}
                className="small"
                name={t("Point {index}", { index: i + 1 })}
                color="#ffffff"
                x={point.x}
                y={point.y}
                selected={point.id === part}
                onChoose={() => setPart(point.id)}
                onMove={(x, y) => setPoint(point.id, { x, y })}
                onRemove={() => {
                  removePoint(point.id);
                  focusNext();
                }}
              >
                <b translate="no">{i + 1}</b>
              </Lamp>
            ))}
          </>
        ) : null}
        {shape.mode === "clip" && (clip.type === "circle" || clip.type === "ellipse") ? <Lamp className="small" name={t("Centre")} color="#ffffff" x={clip.cx} y={clip.cy} onMove={(cx, cy) => setClip({ cx, cy }, "centre")} /> : null}
      </div>
    </div>
  );
}

function RadiusGroups() {
  const { shape, setRadius } = useShape();
  const { radius } = shape;
  const max = radius.unit === "%" ? 50 : 200;
  return (
    <Group title={radius.mode === "blob" ? "Blob handles" : "Corners"} open>
      <Segmented
        label="Radius mode"
        value={radius.mode}
        options={[
          { value: "blob", label: "Blob (8 values)" },
          { value: "corners", label: "Corners" },
        ]}
        onChange={(mode) => setRadius({ mode })}
      />
      {radius.mode === "blob" ? (
        <>
          {EDGES.map(({ key, label }) => (
            <Slider key={key} label={label} value={radius[key]} min={0} max={100} unit="%" onChange={(value) => setRadius({ [key]: value }, `edge-${key}`)} />
          ))}
          <p className="hint">Each edge has one handle. It splits that edge between its two corners, which gives the eight values of the long border-radius form.</p>
        </>
      ) : (
        <>
          <Toggle label="Linked" checked={radius.linked} onChange={(linked) => setRadius(linked ? { linked, tr: radius.tl, br: radius.tl, bl: radius.tl } : { linked })} />
          <Segmented
            label="Radius unit"
            value={radius.unit}
            options={[
              { value: "px", label: <span translate="no">px</span> },
              { value: "%", label: <span translate="no">%</span> },
            ]}
            onChange={(unit) => {
              const most = unit === "%" ? 50 : 200;
              setRadius({ unit, tl: Math.min(radius.tl, most), tr: Math.min(radius.tr, most), br: Math.min(radius.br, most), bl: Math.min(radius.bl, most) });
            }}
          />
          {radius.linked ? <Slider label="All corners" value={radius.tl} min={0} max={max} unit={radius.unit} onChange={(value) => setRadius(corner(radius, "tl", value), "corners")} /> : CORNERS.map(({ key, label }) => <Slider key={key} label={label} value={radius[key]} min={0} max={max} unit={radius.unit} onChange={(value) => setRadius(corner(radius, key, value), `corner-${key}`)} />)}
        </>
      )}
    </Group>
  );
}

function ClipGroups() {
  useLocale();
  const { shape, setClip, setPoint, addPoint, removePoint } = useShape();
  const { clip } = shape;
  const full = clip.points.length >= MAX_POINTS;
  return (
    <Group title="Clip-path" open>
      <Segmented
        label="Clip shape"
        value={clip.type}
        options={[
          { value: "polygon", label: "Polygon" },
          { value: "circle", label: "Circle" },
          { value: "ellipse", label: "Ellipse" },
          { value: "inset", label: "Inset" },
        ]}
        onChange={(type) => setClip({ type })}
      />
      {clip.type === "polygon" ? (
        <>
          <p className="hint">Drag the points on the preview. The small + marks add a point on that edge. Delete removes the focused point.</p>
          <h3>{t("Points ({count})", { count: clip.points.length })}</h3>
          <ol className="points">
            {clip.points.map((point, i) => (
              <li key={point.id}>
                <span translate="no">{i + 1}</span>
                <NumberField label={t("Point {index} X", { index: i + 1 })} value={point.x} min={0} max={100} unit="%" onChange={(x) => setPoint(point.id, { x })} />
                <NumberField label={t("Point {index} Y", { index: i + 1 })} value={point.y} min={0} max={100} unit="%" onChange={(y) => setPoint(point.id, { y })} />
                <button type="button" className="icon-button" disabled={clip.points.length <= 3} aria-label={t("Remove point {index}", { index: i + 1 })} title={clip.points.length <= 3 ? t("A polygon needs at least three points.") : t("Remove point {index}", { index: i + 1 })} onClick={() => removePoint(point.id)}>
                  <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          <div className="ops">
            <Op icon={Plus} label="Add point" disabled={full} why={t("{count} points are the most.", { count: MAX_POINTS })} onClick={() => addPoint(clip.points.length - 1)} />
          </div>
        </>
      ) : clip.type === "inset" ? (
        <>
          {EDGES.map(({ key, name }) => (
            <Slider key={key} label={name} value={clip[key]} min={0} max={49} unit="%" onChange={(value) => setClip({ [key]: value }, `inset-${key}`)} />
          ))}
          <Slider label="Round" value={clip.round} min={0} max={200} unit="px" onChange={(round) => setClip({ round }, "round")} />
        </>
      ) : (
        <>
          {clip.type === "circle" ? (
            <Slider label="Radius" value={clip.r} min={1} max={100} unit="%" onChange={(r) => setClip({ r }, "r")} />
          ) : (
            <>
              <Slider label="Radius X" value={clip.rx} min={1} max={100} unit="%" onChange={(rx) => setClip({ rx }, "rx")} />
              <Slider label="Radius Y" value={clip.ry} min={1} max={100} unit="%" onChange={(ry) => setClip({ ry }, "ry")} />
            </>
          )}
          <Slider label="Centre X" value={clip.cx} min={0} max={100} unit="%" onChange={(cx) => setClip({ cx }, "cx")} />
          <Slider label="Centre Y" value={clip.cy} min={0} max={100} unit="%" onChange={(cy) => setClip({ cy }, "cy")} />
        </>
      )}
    </Group>
  );
}

export function ShapePanel() {
  const { shape, edit } = useShape();
  return (
    <>
      <div className="panel-top">
        <Segmented
          label="Shape tool"
          value={shape.mode}
          options={[
            { value: "radius", label: "Border radius" },
            { value: "clip", label: "Clip-path" },
          ]}
          onChange={(mode) => edit((now) => ({ ...now, mode }))}
        />
      </div>
      {shape.mode === "radius" ? <RadiusGroups /> : <ClipGroups />}
      <p className="hint panel-note">The shape is filled with your gradient. Change it with the Gradient tool.</p>
    </>
  );
}

export function ShapeBar() {
  useLocale();
  const { shape, setRadius, setClip } = useShape();
  const { radius, clip } = shape;
  if (shape.mode === "radius") {
    if (radius.mode === "blob")
      return (
        <div className="ruler-fields">
          <button type="button" className="btn-quiet" onClick={() => setRadius(randomBlob())}>
            <Dices size={19} strokeWidth={2} aria-hidden="true" />
            Random blob
          </button>
          {EDGES.map(({ key, label }) => (
            <label key={key} className="named">
              <span>{label}</span>
              <NumberField value={radius[key]} min={0} max={100} unit="%" onChange={(value) => setRadius({ [key]: value }, `edge-${key}`)} />
            </label>
          ))}
        </div>
      );
    const max = radius.unit === "%" ? 50 : 200;
    if (radius.linked) return <LongSlider label="All corners" value={radius.tl} min={0} max={max} unit={radius.unit} marks={Array.from({ length: 11 }, (_, i) => (i * max) / 10)} onChange={(value) => setRadius(corner(radius, "tl", value), "corners")} />;
    return (
      <div className="ruler-fields">
        {CORNERS.map(({ key, label }) => (
          <label key={key} className="named">
            <span>{label}</span>
            <NumberField value={radius[key]} min={0} max={max} unit={radius.unit} onChange={(value) => setRadius({ [key]: value }, `corner-${key}`)} />
          </label>
        ))}
      </div>
    );
  }
  if (clip.type === "polygon")
    return (
      <ul className="outlines">
        {CLIP_PRESETS.map((preset) => {
          const points = preset.points();
          return (
            <li key={preset.name}>
              <button type="button" className="style" onClick={() => setClip({ points })}>
                <span aria-hidden="true" className="outline" style={{ clipPath: clipCss({ ...clip, points }) }} />
                {preset.name}
              </button>
            </li>
          );
        })}
      </ul>
    );
  if (clip.type === "inset") return <LongSlider label="Round" value={clip.round} min={0} max={200} unit="px" marks={[0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200]} onChange={(round) => setClip({ round }, "round")} />;
  const key = clip.type === "circle" ? "r" : "rx";
  return <LongSlider label={clip.type === "circle" ? "Radius" : "Radius X"} value={clip[key]} min={1} max={100} unit="%" marks={[10, 20, 30, 40, 50, 60, 70, 80, 90, 100]} onChange={(value) => setClip({ [key]: value }, key)} />;
}
