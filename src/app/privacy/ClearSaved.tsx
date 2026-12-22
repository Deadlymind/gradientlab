"use client";

import { useEffect, useState } from "react";
import { forgetOldState } from "@/engine/state";
import { plural, t } from "@/i18n";
import { asideOf, readKey, removeKeys, toast, writeKeys } from "@/kit";
import { changeShelf, clearShelf, useShelf } from "@/lab/shelf";
import { useLocale } from "@/use-locale";

/** The work in progress. Open in two tabs, the lab also keeps the version of the other one. */
const PLACES = ["lab", asideOf("lab")];
type Drafts = readonly (readonly [key: string, value: unknown])[];

/** Shows what this browser keeps for the lab, and throws it away. */
export function ClearSaved() {
  useLocale();
  const { list, ready } = useShelf();
  const [drafts, setDrafts] = useState<Drafts | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all(PLACES.map(async (place) => [place, await readKey(place)] as const))
      .catch(() => [])
      .then((found) => {
        if (active) setDrafts(found.filter(([, value]) => value !== undefined));
      });
    return () => {
      active = false;
    };
  }, []);
  const known = drafts !== null && ready;
  const nothing = known && !drafts.length && !list.length;

  const clear = async () => {
    const before = { drafts: drafts ?? [], list };
    try {
      await removeKeys(PLACES);
      forgetOldState(localStorage);
      await clearShelf();
    } catch {
      toast.error("This browser did not let the saved work go. Clear the data of this site in its settings instead.");
      return;
    }
    setDrafts([]);
    toast.success("Your saved work is cleared", {
      id: "cleared",
      action: {
        label: "Undo",
        onClick: () => {
          void changeShelf(() => before.list);
          void writeKeys(before.drafts).then(
            () => setDrafts(before.drafts),
            () => undefined,
          );
        },
      },
    });
  };
  return (
    <div className="kept">
      <p role="status">{!known ? t("Looking at what this browser keeps…") : nothing ? t("Right now this browser keeps nothing of yours.") : t("Right now this browser keeps:")}</p>
      {known && !nothing ? (
        <ul>
          {drafts.length ? <li>The design you are working on</li> : null}
          {list.length ? <li>{plural(list.length, "{count} saved design", "{count} saved designs")}</li> : null}
        </ul>
      ) : null}
      <button type="button" className="btn" disabled={!known || nothing} onClick={() => void clear()}>
        Clear saved work
      </button>
    </div>
  );
}
