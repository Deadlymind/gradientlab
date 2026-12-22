"use client";
import { Copy, Plus, Trash2 } from "lucide-react";
import { formatColor } from "@/engine/color";
import { FONT_STACKS, SAMPLE_LABEL, type TextDesign, makeTextShadow } from "@/engine/designs";
import { type GradientLayer, layerCss, uid } from "@/engine/gradient";
import { TEXT_SHADOW_PRESETS, textPresetShadows } from "@/engine/presets";
import { type TextShadowLayer, dropShadowCss, textShadowCss } from "@/engine/shadow";
import { t } from "@/i18n";
import { Segmented } from "@/ui/Segmented";
import { ColorField, Slider } from "@/ui/fields";
import { useLocale } from "@/use-locale";
import { type EditLayer, useLab } from "../context";
import { Group, LongSlider, Op, Parts } from "../parts";
import { Ruler } from "../Ruler";
import { BlendGroup, DirectionGroup } from "./layer";

const MAX_SHADOWS = 16;

function useText() {
  const { state, change, part, setPart } = useLab();
  const text = state.text;
  const edit = (next: (design: TextDesign) => TextDesign, label?: string) => change((now) => ({ ...now, text: next(now.text) }), label);
  const set = (next: Partial<TextDesign>, label?: string) => edit((now) => ({ ...now, ...next }), label);
  const editFill: EditLayer = (next: (layer: GradientLayer) => GradientLayer, label) => edit((now) => ({ ...now, gradient: next(now.gradient) }), label);
  const chosen: TextShadowLayer | undefined = text.shadows.find((shadow) => shadow.id === part) ?? text.shadows[0];
  return { text, edit, set, editFill, chosen, setPart };
}

export function TextStage() {
  useLocale();
  const { text } = useText();
  const shadows = text.shadows.length > 0;
  return (
    <div className="scene" style={{ backgroundColor: text.bg }}>
      <p
        className="text-sample"
        dir="auto"
        data-preview="text"
        style={{
          fontFamily: FONT_STACKS[text.font],
          fontSize: text.fontSize,
          fontWeight: text.weight,
          letterSpacing: text.letterSpacing,
          ...(text.gradientOn
            ? { color: "transparent", backgroundImage: layerCss(text.gradient), backgroundClip: "text", WebkitBackgroundClip: "text", filter: shadows ? dropShadowCss(text.shadows) : undefined }
            : { color: text.color, textShadow: shadows ? textShadowCss(text.shadows) : undefined }),
        }}
      >
        {text.sample ? t(SAMPLE_LABEL) : text.text || "\u00a0"}
      </p>
    </div>
  );
}

function ShadowsGroup() {
  useLocale();
  const { text, edit, set, chosen, setPart } = useText();
  const full = text.shadows.length >= MAX_SHADOWS;
  const why = t("{count} shadows are the most.", { count: MAX_SHADOWS });
  const setShadow = (next: Partial<TextShadowLayer>, label: string) => edit((now) => ({ ...now, shadows: now.shadows.map((one) => (one.id === chosen?.id ? { ...one, ...next } : one)) }), `${label}-${chosen?.id}`);
  const add = (shadow: TextShadowLayer) => {
    edit((now) => ({ ...now, shadows: [...now.shadows, shadow] }));
    setPart(shadow.id);
  };
  const at = text.shadows.findIndex((one) => one.id === chosen?.id);
  return (
    <Group title="Text shadows" open value={<span translate="no">{text.shadows.length}</span>}>
      <div className="styles">
        {TEXT_SHADOW_PRESETS.map((preset) => {
          const shadows = textPresetShadows(preset);
          return (
            <button key={preset.name} type="button" className="style" onClick={() => set({ gradientOn: false, color: preset.color, bg: preset.bg, shadows })}>
              <span aria-hidden="true" translate="no" style={{ color: preset.color, backgroundColor: preset.bg, textShadow: textShadowCss(shadows.map((one) => ({ ...one, x: one.x / 2, y: one.y / 2, blur: one.blur / 2 }))) }}>
                Aa
              </span>
              {preset.name}
            </button>
          );
        })}
      </div>
      {text.shadows.length ? <Parts label={t("Shadows")} chosen={chosen?.id ?? ""} onChoose={setPart} parts={text.shadows.map((shadow, i) => ({ id: shadow.id, label: t("Shadow {index}", { index: i + 1 }), paint: formatColor(shadow.color, shadow.alpha) }))} /> : <p className="hint">No shadows. Add one or pick a preset.</p>}
      <div className="ops">
        <Op icon={Plus} label="Add shadow" disabled={full} why={why} onClick={() => add(makeTextShadow())} />
        <Op icon={Copy} label="Duplicate" disabled={full || !chosen} why={full ? why : undefined} onClick={() => chosen && add({ ...chosen, id: uid() })} />
        <Op
          icon={Trash2}
          label="Delete"
          disabled={!chosen}
          onClick={() => {
            edit((now) => ({ ...now, shadows: now.shadows.filter((one) => one.id !== chosen?.id) }));
            setPart((text.shadows[at + 1] ?? text.shadows[at - 1])?.id ?? "");
          }}
        />
      </div>
      {chosen ? (
        <>
          <ColorField label="Shadow colour" color={chosen.color} alpha={chosen.alpha} onChange={(color, alpha) => setShadow(alpha === undefined ? { color } : { color, alpha }, "colour")} />
          <Slider label="Strength" value={Math.round(chosen.alpha * 100)} min={0} max={100} unit="%" onChange={(value) => setShadow({ alpha: value / 100 }, "alpha")} />
          <Slider label="Offset X" value={chosen.x} min={-40} max={40} unit="px" onChange={(x) => setShadow({ x }, "x")} />
          <Slider label="Offset Y" value={chosen.y} min={-40} max={40} unit="px" onChange={(y) => setShadow({ y }, "y")} />
          <Slider label="Blur" value={chosen.blur} min={0} max={60} unit="px" onChange={(blur) => setShadow({ blur }, "blur")} />
        </>
      ) : null}
    </Group>
  );
}

export function TextPanel() {
  useLocale();
  const { text, set, editFill } = useText();
  return (
    <>
      <Group title="Text" open>
        <div className="field">
          <label htmlFor="sample-text">Sample text</label>
          <input id="sample-text" type="text" dir="auto" maxLength={80} data-user-content={text.sample ? undefined : ""} value={text.sample ? t(SAMPLE_LABEL) : text.text} onChange={(event) => set({ text: event.target.value, sample: false }, "text")} />
        </div>
        <Segmented
          label="Font"
          value={text.font}
          options={[
            { value: "sans", label: "Sans" },
            { value: "serif", label: "Serif" },
            { value: "mono", label: "Mono" },
          ]}
          onChange={(font) => set({ font })}
        />
        <Slider label="Size" value={text.fontSize} min={16} max={200} unit="px" onChange={(fontSize) => set({ fontSize }, "size")} />
        <Slider label="Weight" value={text.weight} min={100} max={900} step={100} onChange={(weight) => set({ weight }, "weight")} />
        <Slider label="Letter spacing" value={text.letterSpacing} min={-8} max={24} step={0.5} unit="px" onChange={(letterSpacing) => set({ letterSpacing }, "spacing")} />
        <ColorField label="Background colour" color={text.bg} onChange={(bg) => set({ bg }, "bg")} />
      </Group>
      <Group title="Fill" open value={text.gradientOn ? "Gradient" : "Colour"}>
        <Segmented
          label="Fill"
          value={text.gradientOn ? "gradient" : "colour"}
          options={[
            { value: "gradient", label: "Gradient" },
            { value: "colour", label: "Colour" },
          ]}
          onChange={(fill) => set({ gradientOn: fill === "gradient" })}
        />
        {text.gradientOn ? null : <ColorField label="Text colour" color={text.color} onChange={(color) => set({ color }, "colour")} />}
      </Group>
      {text.gradientOn ? (
        <>
          <DirectionGroup layer={text.gradient} onChange={editFill} />
          <BlendGroup layer={text.gradient} onChange={editFill} />
        </>
      ) : null}
      <ShadowsGroup />
    </>
  );
}

export function TextBar() {
  const { text, set, editFill } = useText();
  return text.gradientOn ? <Ruler layer={text.gradient} onChange={editFill} /> : <LongSlider label="Size" value={text.fontSize} min={16} max={200} unit="px" marks={[20, 40, 60, 80, 100, 120, 140, 160, 180, 200]} onChange={(fontSize) => set({ fontSize }, "size")} />;
}
