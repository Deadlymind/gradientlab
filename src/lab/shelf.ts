"use client";
// The saved designs of this browser. They live in the kit's store on this device, and every tab shows the same.
import { useSyncExternalStore } from "react";
import { type Saved, cleanSaved, mergeSaved } from "@/engine/saved";
import { type ToolData, plainText, readClassicFavourites } from "@/engine/state";
import { fromClassic, readKey, removeKeys, writeKey } from "@/kit";

const KEY = "saved-designs";

type Shelf = {
  list: readonly Saved[];
  /** False until the store has answered. */
  ready: boolean;
  /** This browser does not store anything, for example in a private window. */
  refused: boolean;
};
/** A design as it goes on the shelf now. */
export const shelved = (item: ToolData, id: string, name: string): Saved => ({ ...item, id, name, at: Date.now() });

let shelf: Shelf = { list: [], ready: false, refused: false };
const EMPTY = shelf;
const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

const publish = (next: Shelf) => {
  shelf = next;
  for (const listener of listeners) listener();
};

/** What is stored, and what has been saved in the classic design since the last time. There it stays as it is. */
async function stored(): Promise<Saved[]> {
  const list = cleanSaved(await readKey<unknown>(KEY));
  const { news, taken } = fromClassic("designs", cleanSaved(readClassicFavourites(localStorage)), plainText);
  if (!news.length) return list;
  const merged = mergeSaved(list, news);
  await writeKey(KEY, merged.list);
  // What a full shelf has no room for stays news.
  if (!merged.full) taken();
  return merged.list;
}

let last: Promise<unknown> = Promise.resolve();
/** One after the other, and always on what is really stored: another tab may have changed it in the meantime. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work, work);
  last = mine.catch(() => undefined);
  return mine;
}

const load = () =>
  inTurn(stored).then(
    (list) => publish({ list, ready: true, refused: false }),
    () => publish({ list: shelf.list, ready: true, refused: true }),
  );

/** Changes the shelf. False when this browser refuses to store it; nothing has changed then. */
export async function changeShelf(change: (list: readonly Saved[]) => readonly Saved[]): Promise<boolean> {
  try {
    const list = await inTurn(async () => {
      const next = change(await stored());
      await writeKey(KEY, next);
      return next;
    });
    publish({ list, ready: true, refused: false });
    channel?.postMessage("changed");
    return true;
  } catch {
    publish({ ...shelf, ready: true, refused: true });
    return false;
  }
}

export async function clearShelf(): Promise<void> {
  await inTurn(() => removeKeys([KEY]));
  publish({ list: [], ready: true, refused: false });
  channel?.postMessage("changed");
}

const listen = (listener: () => void) => {
  listeners.add(listener);
  if (!channel && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel("gradientlab.saved");
    channel.onmessage = () => void load();
  }
  if (!shelf.ready) void load();
  return () => {
    listeners.delete(listener);
  };
};

export const useShelf = (): Shelf =>
  useSyncExternalStore(
    listen,
    () => shelf,
    () => EMPTY,
  );
