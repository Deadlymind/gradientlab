"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Link2, Plus, Shuffle, Trash2, Unlink2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CLIP_PRESETS, type ClipDesign, type RadiusDesign, type ShapeDesign, clipCss, radiusCss } from "@/lib/lab/designs";
import { uid } from "@/lib/lab/gradient";
import { DragPoint, NumberInput, Section, Segmented, SliderField, type ToolProps } from "./controls";

const corners = [
  { key: "tl" as const, label: "Top left" },
  { key: "tr" as const, label: "Top right" },
  { key: "br" as const, label: "Bottom right" },
  { key: "bl" as const, label: "Bottom left" },
];

export function randomBlob(): Pick<RadiusDesign, "top" | "right" | "bottom" | "left"> {
  const r = () => Math.round(25 + Math.random() * 50);
  return { top: r(), right: r(), bottom: r(), left: r() };
}

function RadiusControls({ value: r, onChange }: ToolProps<RadiusDesign>) {
  const max = r.unit === "%" ? 50 : 200;
  const setCorner = (key: "tl" | "tr" | "br" | "bl", v: number) => onChange((s) => (s.linked ? { ...s, tl: v, tr: v, br: v, bl: v } : { ...s, [key]: v }), `radius-${key}`);
  return (
    <>
      <Section title="Border radius">
        <Segmented label="Radius mode" value={r.mode} options={[{ value: "blob", label: "Blob (8 values)" }, { value: "corners", label: "Corners" }]} onChange={(v) => onChange((s) => ({ ...s, mode: v }))} />
      </Section>
      {r.mode === "blob" ? (
        <Section
          title="Blob handles"
          action={
            <Button type="button" variant="outline" size="xs" onClick={() => onChange((s) => ({ ...s, ...randomBlob() }))}>
              <Shuffle /> Random blob
            </Button>
          }
        >
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <SliderField key={side} label={`${side} edge`} value={r[side]} min={0} max={100} unit="%" onChange={(v) => onChange((s) => ({ ...s, [side]: v }), `blob-${side}`)} />
          ))}
          <p className="text-xs text-muted-foreground">Each edge has one handle. It splits that edge between its two corners, which gives the eight values of the long border-radius form.</p>
        </Section>
      ) : (
        <Section
          title="Corners"
          action={
            <Button type="button" variant="ghost" size="xs" aria-pressed={r.linked} onClick={() => onChange((s) => ({ ...s, linked: !s.linked, ...(s.linked ? {} : { tr: s.tl, br: s.tl, bl: s.tl }) }))}>
              {r.linked ? <Link2 /> : <Unlink2 />} {r.linked ? "Linked" : "Separate"}
            </Button>
          }
        >
          <Segmented label="Radius unit" value={r.unit} options={[{ value: "px", label: "px" }, { value: "%", label: "%" }]} onChange={(v) => onChange((s) => ({ ...s, unit: v, tl: Math.min(s.tl, v === "%" ? 50 : 200), tr: Math.min(s.tr, v === "%" ? 50 : 200), br: Math.min(s.br, v === "%" ? 50 : 200), bl: Math.min(s.bl, v === "%" ? 50 : 200) }))} />
          {r.linked ? (
            <SliderField label="All corners" value={r.tl} min={0} max={max} unit={r.unit} onChange={(v) => setCorner("tl", v)} />
          ) : (
            corners.map((c) => <SliderField key={c.key} label={c.label} value={r[c.key]} min={0} max={max} unit={r.unit} onChange={(v) => setCorner(c.key, v)} />)
          )}
        </Section>
      )}
    </>
  );
}

function ClipControls({ value: c, onChange }: ToolProps<ClipDesign>) {
  useLocale();
  const set = <K extends keyof ClipDesign>(key: K, v: ClipDesign[K]) => onChange((s) => ({ ...s, [key]: v }), `clip-${key}`);
  return (
    <>
      <Section title="Clip-path">
        <Segmented
          label="Clip shape"
          value={c.type}
          options={[{ value: "polygon", label: "Polygon" }, { value: "circle", label: "Circle" }, { value: "ellipse", label: "Ellipse" }, { value: "inset", label: "Inset" }]}
          onChange={(v) => set("type", v)}
        />
      </Section>
      {c.type === "polygon" ? (
        <>
          <Section title="Shapes">
            <div className="grid grid-cols-7 gap-1.5">
              {CLIP_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  title={preset.name}
                  aria-label={`Shape: ${preset.name}`}
                  className="aspect-square rounded-md border border-border p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onChange((s) => ({ ...s, points: preset.points() }))}
                >
                  <span className="block size-full bg-foreground/80" style={{ clipPath: clipCss({ ...c, type: "polygon", points: preset.points() }) }} />
                </button>
              ))}
            </div>
          </Section>
          <Section
            title={<span translate="no">{t("Points ({count})", { count: c.points.length })}</span>}
            action={
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={c.points.length >= 40}
                onClick={() =>
                  onChange((s) => {
                    const a = s.points[s.points.length - 1];
                    const b = s.points[0];
                    return { ...s, points: [...s.points, { id: uid(), x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }] };
                  })
                }
              >
                <Plus /> Add point
              </Button>
            }
          >
            <ul className="grid grid-cols-2 gap-x-2 gap-y-1.5">
              {c.points.map((p, i) => (
                <li key={p.id} className="flex items-center gap-1">
                  <span className="w-4 font-mono text-[11px] text-muted-foreground">{i + 1}</span>
                  <NumberInput className="w-14" label="Point {index} X" index={i + 1} value={p.x} min={0} max={100} onChange={(x) => onChange((s) => ({ ...s, points: s.points.map((q) => (q.id === p.id ? { ...q, x } : q)) }), `pt-${p.id}`)} />
                  <NumberInput className="w-14" label="Point {index} Y" index={i + 1} value={p.y} min={0} max={100} onChange={(y) => onChange((s) => ({ ...s, points: s.points.map((q) => (q.id === p.id ? { ...q, y } : q)) }), `pt-${p.id}`)} />
                  <Button type="button" variant="ghost" size="icon-xs" translate="no" aria-label={t("Remove point {index}", { index: i + 1 })} disabled={c.points.length <= 3} onClick={() => onChange((s) => ({ ...s, points: s.points.filter((q) => q.id !== p.id) }))}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">Drag the points on the preview. The small + marks add a point on that edge. Delete removes the focused point.</p>
          </Section>
        </>
      ) : null}
      {c.type === "circle" || c.type === "ellipse" ? (
        <Section title="Size and position">
          {c.type === "circle" ? (
            <SliderField label="Radius" value={c.r} min={1} max={100} unit="%" onChange={(v) => set("r", v)} />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <SliderField label="Radius X" value={c.rx} min={1} max={100} unit="%" onChange={(v) => set("rx", v)} />
              <SliderField label="Radius Y" value={c.ry} min={1} max={100} unit="%" onChange={(v) => set("ry", v)} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <SliderField label="Centre X" value={c.cx} min={0} max={100} unit="%" onChange={(v) => set("cx", v)} />
            <SliderField label="Centre Y" value={c.cy} min={0} max={100} unit="%" onChange={(v) => set("cy", v)} />
          </div>
        </Section>
      ) : null}
      {c.type === "inset" ? (
        <Section title="Inset">
          <div className="grid grid-cols-2 gap-3">
            {(["top", "right", "bottom", "left"] as const).map((side) => (
              <SliderField key={side} label={side} value={c[side]} min={0} max={49} unit="%" onChange={(v) => set(side, v)} />
            ))}
          </div>
          <SliderField label="Round" value={c.round} min={0} max={200} unit="px" onChange={(v) => set("round", v)} />
        </Section>
      ) : null}
    </>
  );
}

export function ShapeControls({ value: shape, onChange }: ToolProps<ShapeDesign>) {
  return (
    <>
      <Section title="Tool">
        <Segmented label="Shape tool" value={shape.mode} options={[{ value: "radius", label: "Border radius" }, { value: "clip", label: "Clip-path" }]} onChange={(v) => onChange((s) => ({ ...s, mode: v }))} />
      </Section>
      {shape.mode === "radius" ? (
        <RadiusControls value={shape.radius} onChange={(recipe, tag) => onChange((s) => ({ ...s, radius: recipe(s.radius) }), tag)} />
      ) : (
        <ClipControls value={shape.clip} onChange={(recipe, tag) => onChange((s) => ({ ...s, clip: recipe(s.clip) }), tag)} />
      )}
    </>
  );
}

export function ShapePreview({ value: shape, onChange, userGradient }: ToolProps<ShapeDesign> & { userGradient: string }) {
  useLocale();
  const { radius: r, clip: c } = shape;
  const fill: React.CSSProperties = { backgroundColor: "#5b2bff", backgroundImage: userGradient };
  const setRadius = (side: "top" | "right" | "bottom" | "left", v: number) => onChange((s) => ({ ...s, radius: { ...s.radius, [side]: v } }), `blob-${side}`);
  const setClip = (recipe: (c: ClipDesign) => ClipDesign, tag?: string) => onChange((s) => ({ ...s, clip: recipe(s.clip) }), tag);
  return (
    <div className="bg-dots grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-2xl border border-border">
      <div className="relative aspect-square h-[72%]">
        <div className="absolute inset-0 rounded-sm border border-dashed border-foreground/25" />
        {shape.mode === "radius" ? (
          <>
            <div data-preview="shape" className="absolute inset-0" style={{ ...fill, borderRadius: radiusCss(r) }} />
            {r.mode === "blob" ? (
              <>
                <DragPoint label="Top edge handle" x={r.top} y={0} onMove={(x) => setRadius("top", x)} />
                <DragPoint label="Right edge handle" x={100} y={r.right} onMove={(_, y) => setRadius("right", y)} />
                <DragPoint label="Bottom edge handle" x={r.bottom} y={100} onMove={(x) => setRadius("bottom", x)} />
                <DragPoint label="Left edge handle" x={0} y={r.left} onMove={(_, y) => setRadius("left", y)} />
              </>
            ) : null}
          </>
        ) : (
          <>
            <div className="absolute inset-0 opacity-15" style={fill} />
            <div data-preview="shape" className="absolute inset-0" style={{ ...fill, clipPath: clipCss(c) }} />
            {c.type === "polygon" ? (
              <>
                {c.points.map((p, i) => {
                  const next = c.points[(i + 1) % c.points.length];
                  return (
                    <button
                      key={`mid-${p.id}`}
                      type="button"
                      tabIndex={-1}
                      translate="no"
                      aria-label={t("Add a point after point {index}", { index: i + 1 })}
                      className="absolute z-[5] grid size-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-foreground/40 bg-background/90 text-[10px] leading-none text-foreground opacity-60 hover:opacity-100"
                      style={{ left: `${(p.x + next.x) / 2}%`, top: `${(p.y + next.y) / 2}%` }}
                      onClick={() =>
                        setClip((s) => {
                          const points = [...s.points];
                          points.splice(i + 1, 0, { id: uid(), x: Math.round((p.x + next.x) / 2), y: Math.round((p.y + next.y) / 2) });
                          return { ...s, points };
                        })
                      }
                    >
                      +
                    </button>
                  );
                })}
                {c.points.map((p, i) => (
                  <DragPoint
                    key={p.id}
                    label="Point {index}" index={i + 1}
                    x={p.x}
                    y={p.y}
                    className="size-4"
                    color="#ffffff"
                    onMove={(x, y) => setClip((s) => ({ ...s, points: s.points.map((q) => (q.id === p.id ? { ...q, x, y } : q)) }), `pt-${p.id}`)}
                    onDelete={c.points.length > 3 ? () => setClip((s) => ({ ...s, points: s.points.filter((q) => q.id !== p.id) })) : undefined}
                  />
                ))}
              </>
            ) : null}
            {c.type === "circle" || c.type === "ellipse" ? <DragPoint label="Centre" x={c.cx} y={c.cy} color="#ffffff" onMove={(x, y) => setClip((s) => ({ ...s, cx: x, cy: y }), "clip-centre")} /> : null}
          </>
        )}
      </div>
    </div>
  );
}
