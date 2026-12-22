"use client";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { useLab } from "../context";

/** A solid plate on the corner of the light. It is not a dialog: the light and everything else stay in reach. */
export function Plate({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  const { open } = useLab();
  const plate = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    plate.current?.focus({ preventScroll: true });
    // On a phone it takes the place of the controls, so the page goes where it is.
    if (window.matchMedia("(max-width: 960px)").matches) plate.current?.scrollIntoView({ block: "nearest" });
    return () => {
      // Whoever has gone on to another place is left there.
      if (before instanceof HTMLElement && (document.activeElement === document.body || !document.activeElement)) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <section ref={plate} className={`plate ${className}`} aria-label={title} tabIndex={-1}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close" title="Close" onClick={() => open(null)}>
          <X size={22} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>
      {children}
    </section>
  );
}
