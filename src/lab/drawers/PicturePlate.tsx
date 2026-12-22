"use client";
import { ImageUp } from "lucide-react";
import { useEffect, useState } from "react";
import type { StopCount } from "@/engine/picture";
import type { ToolData } from "@/engine/state";
import { type Readings, readPicture } from "@/engine/work";
import { t } from "@/i18n";
import { Segmented } from "@/ui/Segmented";
import { type OpenedPicture, openPicture } from "@/ui/open-picture";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { Thumb } from "../Thumb";
import { Plate } from "./Plate";
import { Peek } from "./PresetsPlate";

type Work = { file: File; count: StopCount; picture?: OpenedPicture; readings?: Readings; problem?: string };

/** Opens the picture once, and reads it again whenever another number of colours is wanted. */
function useReadings(file: File | null, count: StopCount): Work | null {
  const [picture, setPicture] = useState<{ file: File; opened: OpenedPicture | null } | null>(null);
  const [found, setFound] = useState<{ picture: OpenedPicture; count: StopCount; readings: Readings | null } | null>(null);
  useEffect(() => {
    if (!file) return;
    let active = true;
    let url = "";
    openPicture(file).then(
      (opened) => {
        url = opened.url;
        if (active) setPicture({ file, opened });
        else URL.revokeObjectURL(url);
      },
      () => active && setPicture({ file, opened: null }),
    );
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  const opened = picture && picture.file === file ? picture.opened : undefined;
  useEffect(() => {
    if (!opened) return;
    const job = new AbortController();
    readPicture(opened.pixels, count, job.signal).then(
      (readings) => setFound({ picture: opened, count, readings }),
      () => {
        if (!job.signal.aborted) setFound({ picture: opened, count, readings: null });
      },
    );
    return () => job.abort();
  }, [opened, count]);
  if (!file) return null;
  if (opened === null) return { file, count, problem: "This picture could not be opened. Try a PNG, JPEG or WebP file." };
  if (!opened) return { file, count };
  // The old result stays in sight until the new one is there.
  if (!found || found.picture !== opened) return { file, count, picture: opened };
  if (!found.readings) return { file, count, picture: opened, problem: "No colours could be read from this picture. Is it completely transparent?" };
  return { file, count, picture: opened, readings: found.readings };
}

const COUNTS: { value: string; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5" },
];

export function PicturePlate() {
  useLocale();
  const { file, pickFile } = useLab();
  const [count, setCount] = useState<StopCount>("auto");
  const work = useReadings(file, count);
  const offers: { item: ToolData; name: string; about: string }[] = work?.readings
    ? [
        { item: { tool: "gradient", data: work.readings.gradient.design }, name: "Use the gradient", about: t("{share}% like the picture", { share: Math.round(work.readings.gradient.match * 100) }) },
        { item: { tool: "gradient", data: work.readings.gradient.design }, name: "Use the mesh", about: t("{share}% like the picture", { share: Math.round(work.readings.mesh.match * 100) }) },
      ]
    : [];
  return (
    <Plate title="From a picture">
      {!work ? (
        <div className="empty">
          <ImageUp size={34} strokeWidth={1.75} aria-hidden="true" />
          <p>Drop a photo anywhere on this page, paste one, or choose a file. The lab finds the direction of the light and the few colours that rebuild it.</p>
          <button type="button" className="btn" onClick={pickFile}>
            Choose a picture
          </button>
          <p className="hint">The picture stays on your device.</p>
        </div>
      ) : (
        <>
          <div className="photo">
            {/* The address points into this tab's memory, so there is nothing for next/image to do. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {work.picture ? <img className="checks" src={work.picture.url} width={work.picture.width} height={work.picture.height} alt={t("The picture you chose")} /> : null}
          </div>
          {work.problem ? <p className="problem">{work.problem}</p> : null}
          {work.problem ? null : (
            <>
              <div className="plate-row">
                <span id="count-label">Colours in the gradient</span>
                <Segmented label="Colours in the gradient" value={String(count)} options={COUNTS} onChange={(value) => setCount(value === "auto" ? "auto" : (Number(value) as StopCount))} />
              </div>
              <div className="offers" aria-busy={!work.readings}>
                {offers.length
                  ? offers.map(({ item, name, about }) => (
                      <Peek key={name} item={item} className="offer">
                        <Thumb item={item} />
                        <strong>{name}</strong>
                        <span>{about}</span>
                      </Peek>
                    ))
                  : [0, 1].map((one) => <span key={one} className="offer-wait" />)}
              </div>
              <p className="sr" role="status">
                {work.readings ? t("The gradient and the mesh are ready.") : t("Reading the colours…")}
              </p>
            </>
          )}
          <button type="button" className="btn-quiet" onClick={pickFile}>
            Choose another picture
          </button>
        </>
      )}
    </Plate>
  );
}
