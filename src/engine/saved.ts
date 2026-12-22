/** The shelf of saved designs: what is kept, how it is searched, and the file it can be written to. */
import { TOOL_LABELS, type ToolData, cleanToolData } from "./state";
import { uid } from "./gradient";

export type Saved = ToolData & { id: string; name: string; /** When it was saved, in milliseconds. */ at: number };

export const MAX_SAVED = 500;
export const MAX_NAME = 60;
const SIGN = "gradientlab";

/** Reads designs from the shelf, an opened file or the favourites of the old lab. Nothing in there is trusted. */
export function cleanSaved(list: unknown): Saved[] {
  if (!Array.isArray(list)) return [];
  const taken = new Set<string>();
  return list.slice(0, MAX_SAVED).flatMap((entry): Saved[] => {
    if (!entry || typeof entry !== "object") return [];
    const o = entry as Record<string, unknown>;
    const item = cleanToolData(o.tool, o.data);
    if (!item) return [];
    const id = typeof o.id === "string" && /^[\w-]{1,24}$/.test(o.id) && !taken.has(o.id) ? o.id : uid();
    taken.add(id);
    return [{ ...item, id, name: typeof o.name === "string" ? o.name.trim().slice(0, MAX_NAME) : "", at: typeof o.at === "number" && Number.isFinite(o.at) && o.at > 0 ? o.at : 0 }];
  });
}

export const writeSaved = (list: readonly Saved[]): string => JSON.stringify({ app: SIGN, version: 1, designs: list }, null, 2);

/** The designs of a file, or null when it is not one of ours. The old lab's bare list counts too. */
export function readSaved(text: string): Saved[] | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed)) {
      const designs = cleanSaved(parsed);
      return designs.length ? designs : null;
    }
    if (!parsed || typeof parsed !== "object" || (parsed as { app?: unknown }).app !== SIGN) return null;
    return cleanSaved((parsed as { designs?: unknown }).designs);
  } catch {
    return null;
  }
}

/** Whether two designs look the same. Which of its parts is chosen does not count. */
export function sameWork(a: ToolData, b: ToolData): boolean {
  const plain = ({ tool, data }: ToolData) => JSON.stringify(cleanToolData(tool, data), (key, value: unknown) => (key === "activeId" ? undefined : value));
  return a.tool === b.tool && plain(a) === plain(b);
}

const sameDesign = (a: Saved, b: Saved) => a.tool === b.tool && a.name === b.name && JSON.stringify(a.data) === JSON.stringify(b.data);

/** Puts designs on the shelf, newest first. What is there already is not doubled, and nothing is pushed off. */
export function mergeSaved(shelf: readonly Saved[], incoming: readonly Saved[]): { list: Saved[]; /** The ids under which the new ones stand now. */ added: string[]; known: number; full: number } {
  const list = [...shelf];
  const ids = new Set(shelf.map(({ id }) => id));
  const added: string[] = [];
  let known = 0;
  let full = 0;
  for (const one of incoming) {
    if (list.some((other) => sameDesign(one, other))) known++;
    else if (list.length >= MAX_SAVED) full++;
    else {
      const id = ids.has(one.id) ? uid() : one.id;
      list.push({ ...one, id });
      ids.add(id);
      added.push(id);
    }
  }
  return { list: list.sort((a, b) => b.at - a.at), added, known, full };
}

/** Every word has to appear in the name or in the kind of design. */
export function findSaved(list: readonly Saved[], query: string, kindOf: (item: Saved) => string = (item) => TOOL_LABELS[item.tool]): Saved[] {
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const words = plain(query).split(/\s+/).filter(Boolean);
  return words.length ? list.filter((item) => words.every((word) => plain(`${item.name} ${kindOf(item)}`).includes(word))) : [...list];
}
