"use client";
import { Bookmark, Download, FolderOpen, Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { uid } from "@/engine/gradient";
import { MAX_NAME, MAX_SAVED, type Saved, findSaved, sameWork, writeSaved } from "@/engine/saved";
import { TOOL_LABELS, type ToolData } from "@/engine/state";
import { locale, plural, t } from "@/i18n";
import { save, toast } from "@/kit";
import { once } from "@/ui/once";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { stopped, tell } from "../parts";
import { changeShelf, shelved, useShelf } from "../shelf";
import { Thumb } from "../Thumb";
import { Plate } from "./Plate";

const NAME_HINTS: Record<ToolData["tool"], string> = {
  gradient: "Name this gradient",
  mesh: "Name this mesh",
  shadow: "Name this box shadow",
  text: "Name this text",
  glass: "Name this glass",
  shape: "Name this shape",
};
const refused = () => toast.error("This browser does not let the site keep anything. Export your designs to a file instead.");
const titleOf = (item: Saved) => item.name || t("Untitled");

function Entry({ item, onRemoved }: { item: Saved; onRemoved: () => void }) {
  useLocale();
  const { take } = useLab();
  const [name, setName] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const editing = name !== null;
  useEffect(() => {
    if (editing) field.current?.select();
  }, [editing]);
  const rename = async () => {
    if (name === null) return;
    const next = name.trim().slice(0, MAX_NAME);
    setName(null);
    if (next !== item.name && !(await changeShelf((list) => list.map((one) => (one.id === item.id ? { ...one, name: next } : one))))) refused();
  };
  const remove = async () => {
    let at = 0;
    const gone = await changeShelf((list) => {
      at = list.findIndex((one) => one.id === item.id);
      return list.filter((one) => one.id !== item.id);
    });
    if (!gone) return refused();
    onRemoved();
    toast(t("Deleted “{name}”", { name: titleOf(item) }), { id: "deleted", action: { label: "Undo", onClick: () => void changeShelf((list) => (list.some((one) => one.id === item.id) ? list : list.toSpliced(at, 0, item))) } });
  };
  const date = item.at ? new Date(item.at).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) : "";
  return (
    <li className="saved">
      {editing ? (
        <form
          className="saved-rename"
          onSubmit={(event) => {
            event.preventDefault();
            void rename();
          }}
        >
          <input
            ref={field}
            type="text"
            dir="auto"
            data-user-content=""
            aria-label={t("Name for this design")}
            maxLength={MAX_NAME}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => void rename()}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              // Escape ends the renaming, and does not close the plate as well.
              event.preventDefault();
              setName(null);
            }}
          />
        </form>
      ) : (
        <button type="button" className="saved-open" onClick={() => take(item, item.id)}>
          <Thumb item={item} />
          <span>
            <strong dir="auto" data-user-content="">
              {titleOf(item)}
            </strong>
            <span>
              <span>{TOOL_LABELS[item.tool]}</span> <span translate="no">{date}</span>
            </span>
          </span>
        </button>
      )}
      <button type="button" className="icon-button" translate="no" aria-label={t("Rename {name}", { name: titleOf(item) })} title={t("Rename")} onClick={() => setName(item.name)}>
        <Pencil size={18} strokeWidth={2} aria-hidden="true" />
      </button>
      <button type="button" className="icon-button" translate="no" aria-label={t("Delete {name}", { name: titleOf(item) })} title={t("Delete")} onClick={(event) => once(event, () => void remove())}>
        <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </li>
  );
}

export function SavedPlate() {
  useLocale();
  const { state, choose, pickFile } = useLab();
  const { list, ready } = useShelf();
  const { tool } = state;
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const [searching, setSearching] = useState(false);
  // Once it is there it stays, so that the list does not move when the fifth design goes.
  if (!searching && list.length > 4) setSearching(true);
  const found = findSaved(list, query, (item) => `${TOOL_LABELS[item.tool]} ${t(TOOL_LABELS[item.tool])}`);
  const full = list.length >= MAX_SAVED;

  /** The design on the shelf that this work came from, and the same one once the two differ. */
  const source = list.find((one) => one.id === state.from[tool] && one.tool === tool);
  const older = source && !sameWork(source, { tool, data: state[tool] } as ToolData) ? source : undefined;
  const asSaved = source && !older ? t("This is “{name}”, as it was saved.", { name: titleOf(source) }) : undefined;
  /** Without another name there would only be the same design twice. */
  const why = name.trim() ? undefined : asSaved;

  const keep = async (event: FormEvent) => {
    event.preventDefault();
    if (why && name === "never") return tell(why);
    const item = shelved({ tool, data: state[tool] } as ToolData, uid(), name.trim().slice(0, MAX_NAME));
    let fits = true;
    // Another tab may have filled the shelf in the meantime. The plate says so as soon as it knows.
    const stored = await changeShelf((now) => {
      fits = now.length < MAX_SAVED;
      return fits ? [item, ...now] : now;
    });
    if (!stored) return refused();
    if (!fits) return;
    choose((now) => ({ ...now, from: { ...now.from, [tool]: item.id } }));
    toast.success(t("Saved “{name}”", { name: titleOf(item) }), { id: "kept" });
    setName("");
    setQuery("");
  };

  const update = async () => {
    if (!older) return;
    const next = shelved({ tool, data: state[tool] } as ToolData, older.id, older.name);
    const put = (item: Saved) => changeShelf((now) => now.map((one) => (one.id === item.id ? item : one)));
    if (!(await put(next))) return refused();
    toast.success(t("Updated “{name}”", { name: titleOf(next) }), { id: "kept", action: { label: "Undo", onClick: () => void put(older) } });
  };
  return (
    <Plate title="Saved designs" className="plate-saved">
      <form className="plate-row" onSubmit={(event) => void keep(event)}>
        <Thumb item={{ tool, data: state[tool] } as ToolData} />
        <input ref={field} type="text" dir="auto" className="grow" data-user-content="" aria-label={t("Name for this design")} placeholder={t(NAME_HINTS[tool])} maxLength={MAX_NAME} value={name} onChange={(event) => setName(event.target.value)} />
        {/* The second press of a double click has nothing left to do. */}
        <button type="submit" className="btn" title={why} {...stopped(full || !ready || Boolean(why), why)} onClick={(event) => event.detail > 1 && event.preventDefault()}>
          Save
        </button>
      </form>
      {full ? <p className="hint">{t("The shelf holds {count} designs at most. Delete some first.", { count: MAX_SAVED })}</p> : null}
      {older ? (
        <button type="button" className="btn-quiet btn-long" translate="no" onClick={(event) => once(event, () => void update())}>
          <span>{t("Update “{name}”", { name: titleOf(older) })}</span>
        </button>
      ) : asSaved ? (
        <p className="hint btn-long" translate="no">
          <span>{asSaved}</span>
        </p>
      ) : null}
      {searching && list.length > 4 ? <input ref={search} type="search" className="grow" data-search-field="" aria-label="Search designs" placeholder="Search designs" value={query} onChange={(event) => setQuery(event.target.value)} /> : null}
      {!ready ? null : !list.length ? (
        <div className="empty">
          <Bookmark size={34} strokeWidth={1.75} aria-hidden="true" />
          <p className="hint">Nothing saved yet. Designs you save appear here, ready to reload.</p>
        </div>
      ) : (
        <>
          <p className="sr" role="status">
            {plural(found.length, "{count} design", "{count} designs")}
          </p>
          {found.length ? (
            <ul className="shelf">
              {found.map((item) => (
                <Entry key={item.id} item={item} onRemoved={() => (search.current ?? field.current)?.focus()} />
              ))}
            </ul>
          ) : (
            <p className="hint">No design has this in its name.</p>
          )}
        </>
      )}
      <div className="plate-end">
        <div className="plate-row">
          <button type="button" className="btn-quiet" onClick={pickFile}>
            <FolderOpen size={18} strokeWidth={2} aria-hidden="true" />
            Import
          </button>
          <button type="button" className="btn-quiet" disabled={!list.length} onClick={(event) => once(event, () => save(new Blob([writeSaved(list)], { type: "application/json" }), "gradientlab-designs.json"))}>
            <Download size={18} strokeWidth={2} aria-hidden="true" />
            Export all
          </button>
        </div>
        <p className="hint">Saved in this browser only. Clearing site data removes them.</p>
      </div>
    </Plate>
  );
}
