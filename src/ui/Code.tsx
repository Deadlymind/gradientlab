"use client";
import { type CSSProperties, Fragment, useEffect, useRef } from "react";
import { t } from "@/i18n";

const COLOURS = /(#[0-9a-f]{3,8}\b|(?:rgba?|oklab|oklch|hsla?)\([^()]*\))/gi;

/** Nothing to see in a colour that is completely see-through. */
const clear = (colour: string) => /^#[0-9a-f]{6}00$|[,/] ?0\)$/i.test(colour);

/** Code with a dot of paint in front of every colour. Lines in `marked` stand out. */
export function Code({ text, marked, className = "", label }: { text: string; marked?: (line: string, index: number) => boolean; className?: string; label?: string }) {
  const box = useRef<HTMLPreElement>(null);
  const lines = text.split("\n");
  const on = marked ? lines.findIndex(marked) : -1;
  // What is marked comes into sight. The page itself stays where it is.
  useEffect(() => {
    const pre = box.current;
    const line = on < 0 ? null : pre?.querySelector("[data-on]");
    if (!pre || !line) return;
    const [frame, part] = [pre.getBoundingClientRect(), line.getBoundingClientRect()];
    if (part.top < frame.top) pre.scrollTop += part.top - frame.top - 4;
    else if (part.bottom > frame.bottom) pre.scrollTop += part.bottom - frame.bottom + 4;
  }, [on]);
  return (
    // It scrolls, so the keyboard has to reach it.
    <pre ref={box} className={`code ${className}`} dir="ltr" translate="no" tabIndex={0} role="region" aria-label={label ?? t("Code")}>
      <code>
        {lines.map((line, index) => (
          <span key={index} className="code-line" data-on={marked?.(line, index) || undefined}>
            {line.split(COLOURS).map((part, i) =>
              i % 2 && !clear(part) ? (
                <span key={i} className="code-colour" style={{ "--paint": part } as CSSProperties}>
                  {part}
                </span>
              ) : (
                <Fragment key={i}>{part}</Fragment>
              ),
            )}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}
