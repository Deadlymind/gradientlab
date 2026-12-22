/** The time of a movement on the stage: it can run, stand still, and be put anywhere. */
import type { Motion, MotionLoop } from "@/engine/finish";

export type Time = {
  /** How much of one way is over, 0 to 1. The easing is not part of it. */
  at: number;
  playing: boolean;
};

/** Where a loop is after `rounds` ways: back and forth, from the start again, or at the end for good. */
export function wayAt(loop: MotionLoop, rounds: number): number {
  if (loop === "once") return Math.min(1, rounds);
  const share = rounds % 1;
  return loop === "back" && Math.floor(rounds) % 2 ? 1 - share : share;
}

export type Clock = {
  get: () => Time;
  subscribe: (listener: () => void) => () => void;
  /** Runs from where it is. The length and the way back may change while it runs. */
  play: (motion: () => Pick<Motion, "seconds" | "loop">) => void;
  /** Stands still, here or in another place. */
  rest: (at?: number) => void;
};

export function makeClock(): Clock {
  let time: Time = { at: 0, playing: false };
  let frame = 0;
  const listeners = new Set<() => void>();
  const tell = (next: Time) => {
    if (next.at === time.at && next.playing === time.playing) return;
    time = next;
    for (const listener of listeners) listener();
  };
  return {
    get: () => time,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) cancelAnimationFrame(frame);
      };
    },
    play: (motion) => {
      cancelAnimationFrame(frame);
      let rounds = time.at >= 1 ? (motion().loop === "back" ? 1 : 0) : time.at;
      let before = performance.now();
      const step = (now: number) => {
        const { seconds, loop } = motion();
        // After a pause of the whole tab it goes on where it was.
        rounds += Math.min(100, Math.max(0, now - before)) / 1000 / seconds;
        before = now;
        const over = loop === "once" && rounds >= 1;
        tell({ at: wayAt(loop, rounds), playing: !over });
        if (!over) frame = requestAnimationFrame(step);
      };
      tell({ at: wayAt(motion().loop, rounds), playing: true });
      frame = requestAnimationFrame(step);
    },
    rest: (at = time.at) => {
      cancelAnimationFrame(frame);
      tell({ at, playing: false });
    },
  };
}
