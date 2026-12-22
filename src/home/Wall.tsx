"use client";

import Link from "next/link";
import { type CSSProperties, useMemo, useRef, useState } from "react";
import { type Area, coloursBelow, mostReadable } from "@/engine/contrast";
import { meshCss, meshLayers } from "@/engine/designs";
import { gradientCss, visibleLayers } from "@/engine/gradient";
import { GRADIENT_PRESETS, MESH_PRESETS, meshPresetDesign, presetDesign } from "@/engine/presets";
import { t } from "@/i18n";
import { useBelow } from "@/ui/use-below";
import { useLocale } from "@/use-locale";

type Gel = { name: string; paint: CSSProperties; read: () => { layers: ReturnType<typeof meshLayers>; base?: string } };

const GELS: readonly Gel[] = [
  ...GRADIENT_PRESETS.map((preset): Gel => ({ name: preset.name, paint: { backgroundImage: gradientCss(presetDesign(preset)) }, read: () => ({ layers: visibleLayers(presetDesign(preset)) }) })),
  ...MESH_PRESETS.map((preset): Gel => {
    const mesh = meshPresetDesign(preset);
    return { name: preset.name, paint: { backgroundColor: mesh.base, backgroundImage: meshCss(mesh) }, read: () => ({ layers: meshLayers(mesh), base: mesh.base }) };
  }),
];
/** The picture that lies there before anybody has chosen one. */
const FIRST = GELS.findIndex(({ name }) => name === "Sunrise");
const NAME: Area = { left: 4, top: 14, width: 60, height: 24 };

/** The presets as round gels. The one below the pointer or the focus lights the whole section. */
export function Wall() {
  useLocale();
  const [{ now, before, from }, setLit] = useState({ now: FIRST, before: FIRST, from: "50% 100%" });
  const stage = useRef<HTMLElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const measured = useBelow(stage, label, NAME);
  const gel = GELS[now];
  const best = useMemo(() => {
    const { layers, base } = gel.read();
    return mostReadable(["#1b1430", "#ffffff"], coloursBelow(layers, base, measured.width, measured.height, measured.area, 48, 16));
  }, [gel, measured]);

  const light = (index: number, target: HTMLElement) => {
    const box = stage.current?.getBoundingClientRect();
    const gelBox = target.getBoundingClientRect();
    if (!box || index === now) return;
    setLit({ now: index, before: now, from: `${Math.round(gelBox.left + gelBox.width / 2 - box.left)}px ${Math.round(gelBox.top + gelBox.height / 2 - box.top)}px` });
  };
  return (
    <section ref={stage} className="wall">
      <div className="wall-light" style={GELS[before].paint} />
      <div key={now} className="wall-light wall-flood" style={{ ...gel.paint, "--from": from } as CSSProperties} />
      <p ref={label} className="wall-name" data-plate={best.contrast < 3 || undefined} style={{ color: best.contrast < 3 ? undefined : best.color }}>
        {t(gel.name)}
      </p>
      <div className="wall-plate">
        <div className="wall-words">
          <h2>Or start from one of these</h2>
          <p>{t("Point at one or tap it, and its light fills the background. Its name turns white or ink, whichever reads better, and gets a solid ground where neither does.")}</p>
          <Link className="btn" href={`/lab/?preset=${encodeURIComponent(gel.name)}`}>
            {t("Open {name} in the lab", { name: t(gel.name) })}
          </Link>
        </div>
        <fieldset className="wall-gels">
          <legend className="sr">Presets</legend>
          {GELS.map(({ name, paint }, index) => (
            <label key={name} className="gel" style={paint} title={t(name)} onPointerEnter={(event) => event.pointerType === "mouse" && light(index, event.currentTarget)}>
              <input type="radio" name="gel" checked={index === now} aria-label={t(name)} onChange={(event) => light(index, event.currentTarget)} />
            </label>
          ))}
        </fieldset>
      </div>
    </section>
  );
}
