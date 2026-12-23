"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { type CSSProperties, useMemo, useRef, useState } from "react";
import { coloursBelow, coloursWhile, joined, mostReadable, shownRatio, strayOf } from "@/engine/contrast";
import { meshLayers } from "@/engine/designs";
import { meshAt, meshMotionCss, writeMesh } from "@/engine/motion";
import { getOutput } from "@/engine/output";
import { defaultState, encodeShare } from "@/engine/state";
import { rtl, t } from "@/i18n";
import { copy } from "@/kit";
import { stepAside } from "@/light/aside";
import { type Hour, NARROW, PLACES, PLACES_RTL, type Place, SCENES, driftedPlaces, sceneMesh } from "@/light/scene";
import { Code } from "@/ui/Code";
import { Lamp } from "@/ui/Lamp";
import { Segmented } from "@/ui/Segmented";
import { useAlive, useMedia, useStill } from "@/ui/use-alive";
import { useLocale } from "@/use-locale";
import { type Ground, useFloor } from "./use-floor";

const EMPTY = defaultState();
/** Until the real place of the words is measured. */
const FIRST: Omit<Ground, "taken"> = { width: 1440, height: 900, words: [{ left: 4, top: 10, width: 84, height: 45 }] };

export function Hero() {
  useLocale();
  const { resolvedTheme } = useTheme();
  const alive = useAlive();
  const narrow = useMedia(NARROW);
  const still = useStill();
  const hour: Hour = alive && resolvedTheme === "dark" ? "dark" : "light";
  const [moved, setMoved] = useState<readonly Place[] | null>(null);
  const [moving, setMoving] = useState(false);
  const [held, setHeld] = useState<number | null>(null);
  /** The lamps come on once, when the page opens, and not again after a movement. */
  const [touched, setTouched] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  // Where the style sheet puts the lamps, and where they go when the words of this language are in the way.
  const planned = (alive && rtl() ? PLACES_RTL : PLACES)[narrow ? "narrow" : "wide"];
  const ground = useFloor(stage, words, plate);
  const rested = useMemo(() => (ground ? stepAside(planned, ground) : planned), [planned, ground]);
  const places = moved ?? rested;

  const design = useMemo(() => {
    const mesh = sceneMesh(hour, places);
    if (!moving) return mesh;
    const end = driftedPlaces(places);
    const drifting = writeMesh(mesh, { ...mesh, blobs: mesh.blobs.map((blob, i) => ({ ...blob, ...end[i] })) }, "end");
    return { ...drifting, motion: { ...drifting.motion, on: true, seconds: 9 } };
  }, [hour, places, moving]);
  const css = useMemo(() => getOutput({ ...EMPTY, tool: "mesh", mesh: design }).css, [design]);

  // What the words lie on, and which colour reads best there.
  const best = useMemo(() => {
    const { width, height, words: areas } = ground ?? FIRST;
    const lightAt = (at: number) => {
      const light = meshAt(design, at);
      return { layers: meshLayers(light), base: light.base };
    };
    // While the light moves, the worst moment counts. The sentence says "at least", so it has to hold on the screen.
    const below = joined(areas.map((area) => (design.motion.on ? coloursWhile(lightAt, width, height, area, 200) : coloursBelow(lightAt(0), width, height, area, 400))));
    return mostReadable(["#1b1430", "#ffffff"], below, undefined, strayOf(design.blobs.length));
  }, [design, ground]);

  /** Takes the lamps where the movement has brought them, so that the one below the finger stays there. */
  const grab = (index: number): Place | undefined => {
    setHeld(index);
    setTouched(true);
    const box = stage.current?.getBoundingClientRect();
    if (!moving || !box) return;
    const now = [...(stage.current?.querySelectorAll(".lamp") ?? [])].map((lamp) => {
      const { left, top, width, height } = lamp.getBoundingClientRect();
      return { x: Math.round(((left + width / 2 - box.left) / box.width) * 1000) / 10, y: Math.round(((top + height / 2 - box.top) / box.height) * 1000) / 10 };
    });
    setMoved(now);
    setMoving(false);
    return now[index];
  };

  // Also while they move: the movement goes over it, and says nothing about what stays the same.
  const own = places !== planned ? Object.fromEntries(places.flatMap(({ x, y }, i) => [[`--lamp-${i + 1}-x`, `${x}%`], [`--lamp-${i + 1}-y`, `${y}%`]])) : {};
  return (
    <section ref={stage} className="hero dawn" data-touched={touched || undefined} data-moving={moving || undefined} style={{ ...own, ...(alive ? { "--on-light": best.color } : {}) } as CSSProperties}>
      {moving ? <style>{meshMotionCss(design, { selector: ".hero.dawn", inherits: true }) ?? ""}</style> : null}
      <div ref={words} className="hero-words">
        <h1>
          <span>Move the light.</span> <span>Copy the CSS.</span>
        </h1>
        <div className="hero-text">
          <p>Four lamps light this page. Drag one and the CSS follows.</p>
          <p className="hero-measure">{t("These words have a contrast of at least {ratio}:1, measured on the colours below them.", { ratio: shownRatio(best.contrast) })}</p>
        </div>
      </div>
      {places.map(({ x, y }, i) => (
        <Lamp
          key={i}
          x={x}
          y={y}
          color={SCENES[hour].lamps[i]}
          name={t("Lamp {index}", { index: i + 1 })}
          // Before a lamp is moved the style sheet knows best where it is, and while they all move the movement does.
          style={{ "--x": `var(--lamp-${i + 1}-x)`, "--y": `var(--lamp-${i + 1}-y)`, "--lamp": `var(--lamp-${i + 1})`, "--on-lamp": "var(--on-light)" } as CSSProperties}
          onGrab={() => grab(i)}
          onRelease={() => setHeld(null)}
          onMove={(nextX, nextY) => setMoved((now) => (now ?? places).map((place, n) => (n === i ? { x: nextX, y: nextY } : place)))}
        />
      ))}
      <div ref={plate} className="hero-plate">
        <Segmented
          label={t("The light")}
          value={moving ? "moving" : "still"}
          options={[
            { value: "still", label: "Still" },
            { value: "moving", label: "Moving" },
          ]}
          onChange={(value) => {
            setTouched(true);
            setMoving(value === "moving");
          }}
        />
        {moving && still ? <p className="hero-note">Your device asks for less motion, so the light rests here. The CSS does the same for your visitors.</p> : null}
        <Code text={css} label="CSS" marked={(line) => held !== null && line.includes(`radial-gradient(at ${places[held].x}% ${places[held].y}%`)} />
        <div className="hero-acts">
          <button type="button" className="btn-quiet" onClick={() => void copy(css, "CSS copied")}>
            Copy CSS
          </button>
          <Link className="btn" href={`/lab/#d=${encodeShare({ tool: "mesh", data: design })}`}>
            Open this in the lab
          </Link>
        </div>
      </div>
    </section>
  );
}
