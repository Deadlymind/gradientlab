"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

export function HomeHeadline() {
  useLocale();
  const heading = t("Mix your CSS by eye, copy it by the line.");
  const emphasis = t("by eye");
  const start = heading.indexOf(emphasis);
  return (
    <h1 translate="no" className="mt-4 text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl lg:text-[3.4rem]">
      {start < 0 ? heading : (
        <>
          {heading.slice(0, start)}
          <span className="text-spectrum">{emphasis}</span>
          {heading.slice(start + emphasis.length)}
        </>
      )}
    </h1>
  );
}
