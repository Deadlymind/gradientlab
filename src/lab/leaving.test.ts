import { describe, expect, it } from "vitest";
import { leaveNote, putNote, readNote, takeNote } from "./leaving";

const store = (): Storage => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) } as Storage;
};

describe("the note of a page that is closing", () => {
  it("counts when the database has nothing, or something older", () => {
    for (const savedAt of [null, 99]) {
      const small = store();
      leaveNote(small, { tool: "mesh" }, 100);
      expect(takeNote(small, savedAt)).toEqual({ tool: "mesh" });
    }
  });

  it("gives way to newer work, and is gone after it was read", () => {
    const small = store();
    leaveNote(small, { tool: "mesh" }, 100);
    expect(takeNote(small, 101)).toBeUndefined();
    expect(readNote(small)).toBeNull();
    expect(takeNote(small, null)).toBeUndefined();
  });

  it("ignores what is not a note", () => {
    for (const text of ["{oops", "null", "7", "[]", '{"at":5}', '{"at":"5","value":{}}', '{"at":5,"value":3}']) {
      const small = store();
      putNote(small, text);
      expect(takeNote(small, null)).toBeUndefined();
    }
  });

  it("stays quiet where nothing may be stored", () => {
    const refuses = (): never => {
      throw new Error("no");
    };
    const closed = { getItem: refuses, setItem: refuses, removeItem: refuses } as unknown as Storage;
    leaveNote(closed, {}, 1);
    putNote(closed, null);
    expect(takeNote(closed, null)).toBeUndefined();
  });
});
