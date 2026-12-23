"use client";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatColor } from "@/engine/color";
import { FONT_STACKS, MAX_TEXT_SHADOWS, SAMPLE_LABEL, TEXT_ROOM, type TextDesign, makeTextShadow } from "@/engine/designs";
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

function useText() {
  const { state, change, part, setPart } = useLab();
  const text = state.text;
  const edit = (next: (design: TextDesign) => TextDesign, label?: string) => change((now) => ({ ...now, text: next(now.text) }), label);
  const set = (next: Partial<TextDesign>, label?: string) => edit((now) => ({ ...now, ...next }), label);
  const editFill: EditLayer = (next: (layer: GradientLayer) => GradientLayer, label) => edit((now) => ({ ...now, gradient: next(now.gradient) }), label);
  const chosen: TextShadowLayer | undefined = text.shadows.find((shadow) => shadow.id === part) ?? text.shadows[0];
  return { text, edit, set, editFill, chosen, setPart };
}

/** Room at each side for the button that folds the panel away. */
const EDGE = 52;
/** A word that would get smaller than this is broken instead. */
const SMALLEST = 20;
/** Shows a sample that is larger than the stage in a smaller scale. What is set stays what is copied. */
function useFit() {
  const scene = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLParagraphElement>(null);
  const [share, setShare] = useState(1);
  useEffect(() => {
    const [box, sample] = [scene.current, words.current];
    if (!box || !sample) return;
    let frame = 0;
    /** Whether it has room at this scale. The smaller it is, the longer its lines may be. */
    const fits = (scale: number) => {
      const [wide, high] = [box.clientWidth - 2 * EDGE, box.clientHeight * 0.84];
      sample.style.maxWidth = `${wide / scale}px`;
      return sample.scrollWidth * scale <= wide + 1 && sample.offsetHeight * scale <= high;
    };
    const largest = () => {
      if (fits(1)) return 1;
      let [low, high] = [0.05, 1];
      for (let i = 0; i < 8; i++) {
        const middle = (low + high) / 2;
        if (fits(middle)) low = middle;
        else high = middle;
      }
      fits(low);
      return low;
    };
    const measure = () => {
      // Whole words first. Only one that would get tiny is broken.
      sample.style.overflowWrap = "";
      let scale = largest();
      if (scale * parseFloat(getComputedStyle(sample).fontSize) < SMALLEST) {
        sample.style.overflowWrap = "anywhere";
        scale = largest();
      }
      sample.style.scale = String(scale);
      setShare(scale);
    };
    const watcher = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    watcher.observe(box);
    watcher.observe(sample);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  }, []);
  return { scene, words, share };
}

export function TextStage() {
  useLocale();
  const { text } = useText();
  const { scene, words, share } = useFit();
  const shadows = text.shadows.length > 0;
  return (
    <div ref={scene} className="scene" style={{ backgroundColor: text.bg }}>
      <p
        ref={words}
        className="text-sample"
        dir="auto"
        data-preview="text"
        style={{
          fontFamily: FONT_STACKS[text.font],
          fontSize: text.fontSize,
          fontWeight: text.weight,
          letterSpacing: text.letterSpacing,
          padding: TEXT_ROOM,
          ...(text.gradientOn
            ? { color: "transparent", backgroundImage: layerCss(text.gradient), backgroundClip: "text", WebkitBackgroundClip: "text", filter: shadows ? dropShadowCss(text.shadows) : undefined }
            : { color: text.color, textShadow: shadows ? textShadowCss(text.shadows) : undefined }),
        }}
      >
        {text.sample ? t(SAMPLE_LABEL) : text.text || "\u00a0"}
      </p>
      {share < 0.995 ? <p className="stage-note">{t("Shown at {percent}% so that all of it fits", { percent: Math.round(share * 100) })}</p> : null}
    </div>
  );
}

function ShadowsGroup() {
  useLocale();
  const { text, edit, set, chosen, setPart } = useText();
  const full = text.shadows.length >= MAX_TEXT_SHADOWS;
  const why = t("There can be {count} shadows at most.", { count: MAX_TEXT_SHADOWS });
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
                a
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
        {/* Without a gradient, the size is the long line on the bar. */}
        {text.gradientOn ? <Slider label="Size" value={text.fontSize} min={16} max={200} unit="px" onChange={(fontSize) => set({ fontSize }, "size")} /> : null}
        <Slider label="Weight" value={text.weight} min={100} max={900} step={100} onChange={(weight) => set({ weight }, "weight")} />
        <Slider label="Letter spacing" value={text.letterSpacing} min={-8} max={24} step={0.5} unit="px" onChange={(letterSpacing) => set({ letterSpacing }, "spacing")} />
        <ColorField label="Background colour" color={text.bg} onChange={(bg) => set({ bg }, "bg")} />
        <p className="hint">The background is only there to look at. It is not part of the code.</p>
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
