// The last moment of a page. What a database begins to write while the page is closing can get lost, so the work
// also goes into the small store that answers at once. The next visit takes whichever of the two is newer.

const KEY = "gradientlab:leaving";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Writes down the work of a page that is closing. */
export function leaveNote(store: Store, value: unknown, at: number): void {
  try {
    store.setItem(KEY, JSON.stringify({ at, value }));
  } catch {
    // Full or forbidden. The database may still have it.
  }
}

/** The note as it is written, to show that there is one and to put it back. */
export function readNote(store: Store): string | null {
  try {
    return store.getItem(KEY);
  } catch {
    return null;
  }
}

export function putNote(store: Store, note: string | null): void {
  try {
    if (note === null) store.removeItem(KEY);
    else store.setItem(KEY, note);
  } catch {
    // Nothing is stored here, so there is nothing to change either.
  }
}

/** Takes the note away, and hands its work back if it is newer than what the database has. */
export function takeNote(store: Store, savedAt: number | null): unknown {
  const text = readNote(store);
  if (text === null) return undefined;
  putNote(store, null);
  try {
    const note: unknown = JSON.parse(text);
    if (typeof note !== "object" || note === null || !("at" in note) || !("value" in note)) return undefined;
    return typeof note.at === "number" && note.at > (savedAt ?? 0) && typeof note.value === "object" && note.value !== null ? note.value : undefined;
  } catch {
    return undefined;
  }
}
