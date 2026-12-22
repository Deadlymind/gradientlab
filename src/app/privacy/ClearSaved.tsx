"use client";

import { useEffect, useState } from "react";
import { mergeSaved } from "@/engine/saved";
import { forgetOldState } from "@/engine/state";
import { plural, t } from "@/i18n";
import { asideOf, earlyOf, readKey, removeKeys, toast, writeKeys } from "@/kit";
import { changeShelf, clearShelf, useShelf } from "@/lab/shelf";
import { useLocale } from "@/use-locale";

/** The work in progress, the version of another tab, and what was changed before the stored work had been read. */
const PLACES = ["lab", asideOf("lab"), earlyOf("lab")];
type Work = readonly (readonly [key: string, value: unknown])[];

/** Shows what this browser keeps for the lab, and throws it away. */
export function ClearSaved() {
  useLocale();
  const { list, ready } = useShelf();
  const [work, setWork] = useState<Work | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all(PLACES.map(async (place) => [place, await readKey(place)] as const))
      .catch(() => [])
      .then((found) => {
        if (active) setWork(found.filter(([, value]) => value !== undefined));
      });
    return () => {
      active = false;
    };
  }, []);
  const known = work !== null && ready;
  const working = known && work.length > 0;
  const nothing = known && !working && !list.length;

  const clear = async () => {
    const before = { work: work ?? [], list };
    try {
      await removeKeys(PLACES);
      forgetOldState(localStorage);
      await clearShelf();
    } catch {
      toast.error("This browser did not let the saved work go. Clear the data of this site in its settings instead.");
      return;
    }
    setWork([]);
    toast.success("Your saved work is cleared", {
      id: "cleared",
      action: {
        label: "Undo",
        onClick: () => {
          // Something may have been saved in another tab since then.
          void changeShelf((now) => mergeSaved(now, before.list).list);
          void writeKeys(before.work.slice(1)).then(
            () => setWork(before.work),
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
          {working ? <li>The design you are working on</li> : null}
          {list.length ? <li>{plural(list.length, "{count} saved design", "{count} saved designs")}</li> : null}
        </ul>
      ) : null}
      <button type="button" className="btn" disabled={!known || nothing} onClick={() => void clear()}>
        Clear saved work
      </button>
    </div>
  );
}
