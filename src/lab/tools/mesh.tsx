"use client";
import { Copy, Plus, Trash2 } from "lucide-react";
import { MAX_BLOBS, type MeshBlob, makeBlob } from "@/engine/designs";
import { uid } from "@/engine/gradient";
import { t } from "@/i18n";
import { ColorField, Slider } from "@/ui/fields";
import { useLocale } from "@/use-locale";
import { useMesh } from "../context";
import { Group, LongSlider, Op, Parts } from "../parts";
import { FinishGroups, Transport } from "./finish";

export function MeshPanel() {
  const { shown, lamp, edit, setLamp } = useMesh();
  return (
    <>
      <Group title="Lamp" open value={<span className="dot" style={{ background: lamp.color }} />}>
        <ColorField label="Colour" color={lamp.color} alpha={lamp.alpha} onChange={(color, alpha) => setLamp(alpha === undefined ? { color } : { color, alpha }, "colour")} />
        <Slider label="Brightness" value={Math.round(lamp.alpha * 100)} min={0} max={100} unit="%" onChange={(value) => setLamp({ alpha: value / 100 }, "alpha")} />
        <Slider label="From the left" value={lamp.x} min={0} max={100} unit="%" onChange={(x) => setLamp({ x }, "x")} />
        <Slider label="From the top" value={lamp.y} min={0} max={100} unit="%" onChange={(y) => setLamp({ y }, "y")} />
      </Group>
      <Group title="Ground" open value={<span className="dot" style={{ background: shown.base }} />}>
        <ColorField label="Base colour" color={shown.base} onChange={(base) => edit((now) => ({ ...now, base }), "base")} />
      </Group>
      <FinishGroups />
    </>
  );
}

export function MeshBar() {
  useLocale();
  const { shown, lamp, edit, setLamp, chooseLamp } = useMesh();
  const { blobs } = shown;
  const at = blobs.findIndex((blob) => blob.id === lamp.id);
  const full = blobs.length >= MAX_BLOBS;
  const why = t("A mesh can have {count} lamps at most.", { count: MAX_BLOBS });
  const add = (blob: MeshBlob) => edit((now) => ({ ...now, blobs: [...now.blobs, blob], activeId: blob.id }));
  return (
    <>
      <Transport />
      <LongSlider label="Reach" value={lamp.size} min={10} max={100} unit="%" marks={[10, 20, 30, 40, 50, 60, 70, 80, 90, 100]} onChange={(size) => setLamp({ size }, "size")}>
        <Parts label={t("Lamps")} chosen={lamp.id} onChoose={chooseLamp} parts={blobs.map((blob, i) => ({ id: blob.id, label: t("Lamp {index}", { index: i + 1 }), paint: blob.color }))}>
          <div className="ops">
            <Op icon={Plus} label="Add lamp" disabled={full} why={why} onClick={() => add(makeBlob("#ff3d8b", 50, 50))} />
            <Op icon={Copy} label="Duplicate" disabled={full} why={why} onClick={() => add({ ...lamp, id: uid(), x: Math.min(100, lamp.x + 8), y: Math.min(100, lamp.y + 8) })} />
            <Op icon={Trash2} label="Delete" bare disabled={blobs.length < 2} why="The last lamp stays." onClick={() => edit((now) => ({ ...now, blobs: now.blobs.filter((one) => one.id !== lamp.id), activeId: (now.blobs[at + 1] ?? now.blobs[at - 1]).id }))} />
          </div>
        </Parts>
      </LongSlider>
    </>
  );
}
