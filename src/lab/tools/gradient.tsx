"use client";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import type { CSSProperties } from "react";
import { type GradientLayer, MAX_LAYERS, layerCss, makeLayer, makeStop, uid } from "@/engine/gradient";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useGradient } from "../context";
import { Group, Op } from "../parts";
import { Ruler } from "../Ruler";
import { FinishGroups, Transport } from "./finish";
import { BlendGroup, DirectionGroup, describeLayer } from "./layer";

/** What a new layer starts with: a soft light in the upper corner, so that the layers below stay in sight. */
const newLayer = () => makeLayer({ type: "radial", shape: "circle", x: 30, y: 30, stops: [makeStop("#ffffff", 0, 0.7), makeStop("#ffffff", 60, 0)] });
const copyOf = (layer: GradientLayer): GradientLayer => ({ ...layer, id: uid(), stops: layer.stops.map((stop) => ({ ...stop, id: uid() })) });

function LayersGroup() {
  useLocale();
  const { shown, edit, chooseLayer } = useGradient();
  const { layers } = shown;
  const chosen = layers.findIndex((layer) => layer.id === shown.activeId);
  const layer = layers[chosen] ?? layers[0];
  const full = layers.length >= MAX_LAYERS;
  const insert = (one: GradientLayer, at: number) => edit((now) => ({ ...now, layers: now.layers.toSpliced(at, 0, one), activeId: one.id }));
  const move = (by: -1 | 1) => edit((now) => ({ ...now, layers: now.layers.toSpliced(chosen, 1).toSpliced(chosen + by, 0, now.layers[chosen]) }));
  return (
    <Group title="Layers" open={layers.length > 1} value={<span translate="no">{layers.length}</span>}>
      <ul className="layers">
        {layers.map((one, i) => (
          <li key={one.id} data-chosen={one.id === layer.id || undefined} data-off={!one.visible || undefined}>
            <button type="button" className="layer" aria-pressed={one.id === layer.id} aria-label={t("Layer {index}, {type}", { index: i + 1, type: t(describeLayer(one)) })} onClick={() => chooseLayer(one.id)}>
              <span className="layer-paint checks" style={{ "--paint": layerCss(one) } as CSSProperties} />
              <span>{describeLayer(one)}</span>
            </button>
            <button type="button" className="icon-button" aria-label={one.visible ? t("Hide layer") : t("Show layer")} title={one.visible ? t("Hide layer") : t("Show layer")} onClick={() => edit((now) => ({ ...now, layers: now.layers.map((each) => (each.id === one.id ? { ...each, visible: !each.visible } : each)) }))}>
              {one.visible ? <Eye size={19} strokeWidth={2} aria-hidden="true" /> : <EyeOff size={19} strokeWidth={2} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
      <div className="ops">
        <Op icon={Plus} label="Add layer" disabled={full} why={t("A gradient can have {count} layers at most.", { count: MAX_LAYERS })} onClick={() => insert(newLayer(), 0)} />
        <Op icon={Copy} label="Duplicate" disabled={full} why={t("A gradient can have {count} layers at most.", { count: MAX_LAYERS })} onClick={() => insert(copyOf(layer), chosen)} />
        <Op icon={ArrowUp} label="Up" disabled={chosen <= 0} onClick={() => move(-1)} />
        <Op icon={ArrowDown} label="Down" disabled={chosen === layers.length - 1} onClick={() => move(1)} />
        <Op
          icon={Trash2}
          label="Delete"
          disabled={layers.length < 2}
          why="The last layer stays."
          onClick={() => edit((now) => ({ ...now, layers: now.layers.filter((one) => one.id !== layer.id), activeId: (now.layers[chosen + 1] ?? now.layers[chosen - 1]).id }))}
        />
      </div>
      {layers.length > 1 ? <p className="hint">Lower layers show through wherever the layers above them are transparent.</p> : null}
    </Group>
  );
}

export function GradientPanel() {
  const { layer, editLayer } = useGradient();
  return (
    <>
      <DirectionGroup layer={layer} onChange={editLayer} />
      <BlendGroup layer={layer} onChange={editLayer} />
      <LayersGroup />
      <FinishGroups />
    </>
  );
}

export function GradientBar() {
  const { layer, editLayer } = useGradient();
  return (
    <>
      <Transport />
      <Ruler layer={layer} onChange={editLayer} />
    </>
  );
}
