"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type MeshBlob, type MeshDesign, makeBlob, meshLayers } from "@/lib/lab/designs";
import { gradientCss } from "@/lib/lab/gradient";
import { MESH_PRESETS, meshPresetDesign } from "@/lib/lab/presets";
import { cn } from "@/lib/utils";
import { ColorField, DragPoint, Section, SliderField, type ToolProps } from "./controls";
import { ContrastHint } from "./gradient-tool";

export function meshBackground(mesh: MeshDesign): React.CSSProperties {
  const layers = meshLayers(mesh);
  return { backgroundColor: mesh.base, backgroundImage: gradientCss({ layers, activeId: "" }) };
}

export function MeshControls({ value: mesh, onChange }: ToolProps<MeshDesign>) {
  useLocale();
  const patch = (id: string, p: Partial<MeshBlob>, tag: string) => onChange((m) => ({ ...m, blobs: m.blobs.map((b) => (b.id === id ? { ...b, ...p } : b)) }), `${tag}-${id}`);
  return (
    <>
      <Section title="Base colour">
        <ColorField label="Base colour" color={mesh.base} onChange={(p) => onChange((m) => ({ ...m, base: p.color ?? m.base }), "mesh-base")} />
      </Section>
      <Section
        title="Colour blobs"
        action={
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={mesh.blobs.length >= 12}
            onClick={() => {
              const blob = makeBlob("#ff3d8b", 50, 50);
              onChange((m) => ({ ...m, blobs: [...m.blobs, blob], activeId: blob.id }));
            }}
          >
            <Plus /> Add blob
          </Button>
        }
      >
        <ul className="space-y-2">
          {mesh.blobs.map((blob, i) => (
            <li
              key={blob.id}
              className={cn("space-y-2 rounded-lg border border-transparent p-2", blob.id === mesh.activeId && "border-border bg-muted/50")}
              onPointerDown={() => blob.id !== mesh.activeId && onChange((m) => ({ ...m, activeId: blob.id }))}
            >
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <ColorField label="Blob {index}" vars={{ index: i + 1 }} color={blob.color} alpha={blob.alpha} onChange={(p) => patch(blob.id, p, "blob-color")} />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  translate="no"
                  aria-label={t("Remove blob {index}", { index: i + 1 })}
                  disabled={mesh.blobs.length <= 1}
                  onClick={() =>
                    onChange((m) => {
                      const blobs = m.blobs.filter((b) => b.id !== blob.id);
                      return { ...m, blobs, activeId: blobs[0].id };
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </div>
              {blob.id === mesh.activeId ? <SliderField label="Spread" value={blob.size} min={10} max={100} unit="%" onChange={(v) => patch(blob.id, { size: v }, "blob-size")} /> : null}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Drag the dots on the preview to move each blob. Blobs listed first sit on top.</p>
      </Section>
      <Section title="Presets">
        <div className="grid grid-cols-5 gap-1.5">
          {MESH_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              title={preset.name}
              aria-label={`Mesh preset: ${preset.name}`}
              className="aspect-square rounded-md border border-border outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
              style={meshBackground(meshPresetDesign(preset))}
              onClick={() => onChange(() => meshPresetDesign(preset))}
            />
          ))}
        </div>
      </Section>
    </>
  );
}

export function MeshPreview({ value: mesh, onChange }: ToolProps<MeshDesign>) {
  const layers = useMemo(() => meshLayers(mesh), [mesh]);
  return (
    <div className="space-y-3">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border">
        <div data-preview="mesh" className="absolute inset-0" style={meshBackground(mesh)} />
        {mesh.blobs.map((blob, i) => (
          <DragPoint
            key={blob.id}
            label="Blob {index}" index={i + 1}
            x={blob.x}
            y={blob.y}
            color={blob.color}
            active={blob.id === mesh.activeId}
            onSelect={() => blob.id !== mesh.activeId && onChange((m) => ({ ...m, activeId: blob.id }))}
            onMove={(x, y) => onChange((m) => ({ ...m, blobs: m.blobs.map((b) => (b.id === blob.id ? { ...b, x, y } : b)) }), `blob-pos-${blob.id}`)}
          />
        ))}
      </div>
      <ContrastHint layers={layers} base={mesh.base} />
    </div>
  );
}
