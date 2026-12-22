"use client";
// What a gradient and a mesh can have on top of their colours: movement, grain, and a headline to test them with.
import { Pause, Play } from "lucide-react";
import { type CSSProperties, useSyncExternalStore } from "react";
import { AA, levelOf, veilFor, worstContrast, WHOLE } from "@/engine/contrast";
import { MOTION_EASES, type MotionLoop, moves } from "@/engine/finish";
import { withMovement } from "@/engine/motion";
import { CHECK_LABEL, type TextCheck } from "@/engine/state";
import { t } from "@/i18n";
import { Segmented } from "@/ui/Segmented";
import { Choice, ColorField, Slider, Toggle } from "@/ui/fields";
import { useStill } from "@/ui/use-alive";
import { useLocale } from "@/use-locale";
import { useColoursBelow, useFinish, useLab, useReading } from "../context";
import { Group, stopped, tell } from "../parts";

const LOOPS: { value: MotionLoop; label: string }[] = [
  { value: "back", label: "There and back" },
  { value: "again", label: "From the start again" },
  { value: "once", label: "One time" },
];

const STILL = "Start and end are the same, so nothing moves yet. Choose End and change an angle, a place or a colour.";
const seconds = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Runs, stops and scrubs the movement, and says which end is being edited. It is only there while there is movement. */
export function Transport() {
  useLocale();
  const { state, clock, play, side, setSide } = useLab();
  const { finish } = useFinish();
  const time = useSyncExternalStore(clock.subscribe, clock.get, clock.get);
  const { motion } = finish;
  if (!motion.on) return null;
  const still = !moves(motion);
  return (
    <div className="transport" data-tool={state.tool}>
      <button type="button" className="play" {...stopped(still, STILL)} aria-label={time.playing ? t("Pause") : t("Play")} title={still ? t(STILL) : time.playing ? t("Pause") : t("Play")} onClick={() => (still ? tell(STILL) : time.playing ? clock.rest() : play())}>
        {time.playing ? <Pause size={20} strokeWidth={2} aria-hidden="true" /> : <Play size={20} strokeWidth={2} aria-hidden="true" />}
      </button>
      <Segmented
        label={t("Edit the start or the end")}
        value={time.playing || (time.at > 0 && time.at < 1) ? "" : side}
        options={[
          { value: "start", label: "Start" },
          { value: "end", label: "End" },
        ]}
        onChange={(next) => next && setSide(next as "start" | "end")}
      />
      <input
        type="range"
        min={0}
        max={1000}
        value={Math.round(time.at * 1000)}
        disabled={still}
        aria-label={t("Moment")}
        aria-valuetext={t("{time} of {total} seconds", { time: seconds(time.at * motion.seconds), total: seconds(motion.seconds) })}
        style={{ "--share": time.at } as CSSProperties}
        onChange={(event) => {
          const at = Number(event.target.value) / 1000;
          clock.rest(at);
          if (at === 0 || at === 1) setSide(at ? "end" : "start");
        }}
      />
      <output className="transport-time" translate="no" dir="ltr">
        {seconds(time.at * motion.seconds)} / {seconds(motion.seconds)} s
      </output>
    </div>
  );
}

function MotionGroup() {
  const { state, change, play, setSide } = useLab();
  const { finish, editFinish } = useFinish();
  const still = useStill();
  const { motion } = finish;
  const set = (next: Partial<typeof motion>, label?: string) => editFinish((now) => ({ motion: { ...now.motion, ...next } }), label);
  const toggle = (on: boolean) => {
    if (!on) {
      setSide("start");
      return set({ on });
    }
    // It moves at once, so that there is something to see and to change.
    change((now) => (now.tool === "mesh" ? { ...now, mesh: withMovement({ ...now.mesh, motion: { ...now.mesh.motion, on } }) } : { ...now, gradient: withMovement({ ...now.gradient, motion: { ...now.gradient.motion, on } }) }));
    setSide("end");
    if (!still) play();
  };
  return (
    <Group title="Motion" open={motion.on} value={motion.on ? <span translate="no">{motion.seconds} s</span> : "Off"}>
      <Toggle label="Move between two states" checked={motion.on} hint={motion.on ? undefined : "Writes CSS keyframes, without any script."} onChange={toggle} />
      {motion.on ? (
        <>
          <p className="hint">{state.tool === "mesh" ? "Choose Start or End below the light, then move the lamps or change their colours." : "Choose Start or End below the light, then change the angle, the place or the colours."}</p>
          <Slider label="Seconds" value={motion.seconds} min={0.5} max={60} step={0.5} unit="s" onChange={(value) => set({ seconds: value }, "seconds")} />
          <Choice label="Easing" value={motion.ease} options={MOTION_EASES} onChange={(ease) => set({ ease })} />
          <Choice label="Repeat" value={motion.loop} options={LOOPS} onChange={(loop) => set({ loop })} />
          <p className="hint">Visitors who have asked for less motion see it standing still.</p>
        </>
      ) : null}
    </Group>
  );
}

function GrainGroup() {
  useLocale();
  const { finish, editFinish } = useFinish();
  const { grain } = finish;
  return (
    <Group title="Grain" open={grain.amount > 0} value={grain.amount ? <span translate="no">{grain.amount}%</span> : "Off"}>
      <Slider label="Amount" value={grain.amount} min={0} max={100} unit="%" hint="Fine grain hides the stripes that large, faint gradients can show." onChange={(amount) => editFinish((now) => ({ grain: { ...now.grain, amount } }), "grain")} />
      {grain.amount ? <Slider label="Grain size" value={grain.size} min={1} max={4} step={0.5} unit="px" onChange={(size) => editFinish((now) => ({ grain: { ...now.grain, size } }), "grain-size")} /> : null}
    </Group>
  );
}

const LEVELS = { AAA: "AAA", AA: "AA", "AA large": "AA large", Fail: "Fail" } as const;

function Level({ contrast }: { contrast: number }) {
  const level = levelOf(contrast);
  return (
    <span className="level" data-level={level}>
      <span translate="no">{(Math.floor(contrast * 10) / 10).toFixed(1)}:1</span> <b>{LEVELS[level]}</b>
    </span>
  );
}

function CheckGroup() {
  useLocale();
  const { state, change } = useLab();
  const { finish, editFinish } = useFinish();
  const { check } = state;
  const reading = useReading();
  const all = useColoursBelow(WHOLE, 1600, 1000);
  const { veil } = finish;
  const [white, black] = [worstContrast("#ffffff", all, veil), worstContrast("#000000", all, veil)];
  const set = (next: Partial<TextCheck>, label?: string) => change((now) => ({ ...now, check: { ...now.check, ...next } }), label);
  const large = check.size >= 24 || (check.size >= 18.7 && check.weight >= 700);
  const wanted = large ? 3 : AA;
  const enough = reading.contrast >= wanted;
  const help = enough ? null : veilFor(reading.color, reading.below, wanted);
  return (
    <Group title="Text check" open={check.on} value={check.on ? <Level contrast={reading.contrast} /> : "Off"}>
      <Toggle label="Lay a headline over it" checked={check.on} hint={check.on ? "Drag it to where your text will stand. It is only for looking and never part of the code or the picture." : undefined} onChange={(on) => set({ on })} />
      {check.on ? (
        <>
          <div className="field">
            <label htmlFor="check-text">Headline</label>
            <input id="check-text" type="text" dir="auto" maxLength={80} value={check.sample ? t(CHECK_LABEL) : check.text} data-user-content={check.sample ? undefined : ""} onChange={(event) => set({ text: event.target.value, sample: false }, "check-text")} />
          </div>
          <Slider label="Size" value={check.size} min={12} max={200} unit="px" onChange={(size) => set({ size }, "check-size")} />
          <Slider label="Weight" value={check.weight} min={100} max={900} step={100} onChange={(weight) => set({ weight }, "check-weight")} />
          <Segmented
            label="Text colour"
            value={check.color === "auto" ? "auto" : "own"}
            options={[
              { value: "auto", label: "The better one" },
              { value: "own", label: "My own" },
            ]}
            onChange={(mode) => set({ color: mode === "auto" ? "auto" : reading.color })}
          />
          {check.color === "auto" ? null : <ColorField label="Text colour" color={check.color} onChange={(color) => set({ color }, "check-colour")} />}
          <Slider label="Across" value={check.x} min={0} max={100} unit="%" onChange={(x) => set({ x }, "check-x")} />
          <Slider label="Down the page" value={check.y} min={0} max={100} unit="%" onChange={(y) => set({ y }, "check-y")} />
          <div className="verdict" data-good={enough || undefined} role="status">
            <Level contrast={reading.contrast} />
            <p>{enough ? "Readable where it stands, even at the worst spot below it." : "Too faint at the worst spot below it."}</p>
            {enough ? null : help ? (
              <button type="button" className="btn-quiet" onClick={() => editFinish(() => ({ veil: help }))}>
                Add a veil that makes it readable
              </button>
            ) : (
              <p>No veil can rescue this colour. Choose a lighter or a darker one.</p>
            )}
          </div>
        </>
      ) : null}
      {veil.alpha > 0 || check.on ? (
        <Slider label="Veil" value={Math.round(veil.alpha * 100)} min={0} max={90} unit="%" hint="One flat colour over the light. It is part of the code." onChange={(value) => editFinish((now) => ({ veil: { ...now.veil, alpha: value / 100 } }), "veil")} />
      ) : null}
      {veil.alpha > 0 ? <ColorField label="Veil colour" color={veil.color} onChange={(color) => editFinish((now) => ({ veil: { ...now.veil, color } }), "veil-colour")} /> : null}
      <div className="worst">
        <h3>Text contrast (worst spot)</h3>
        <p>
          <span>White text</span> <Level contrast={white} />
        </p>
        <p>
          <span>Black text</span> <Level contrast={black} />
        </p>
        {white < AA && black < AA ? <p className="hint">Neither passes AA everywhere. Put text on the lighter or darker end, or add a veil.</p> : null}
      </div>
    </Group>
  );
}

export function FinishGroups() {
  return (
    <>
      <MotionGroup />
      <CheckGroup />
      <GrainGroup />
    </>
  );
}
