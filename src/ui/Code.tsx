"use client";
import { type CSSProperties, Fragment } from "react";
import { t } from "@/i18n";

const COLOURS = /(#[0-9a-f]{3,8}\b|(?:rgba?|oklab|oklch|hsla?)\([^()]*\))/gi;

/** Nothing to see in a colour that is completely see-through. */
const clear = (colour: string) => /^#[0-9a-f]{6}00$|[,/] ?0\)$/i.test(colour);

/** Code with a dot of paint in front of every colour. Lines in `marked` stand out. */
export function Code({ text, marked, className = "", label }: { text: string; marked?: (line: string, index: number) => boolean; className?: string; label?: string }) {
  return (
    // It scrolls, so the keyboard has to reach it.
    <pre className={`code ${className}`} dir="ltr" translate="no" tabIndex={0} role="region" aria-label={label ?? t("Code")}>
      <code>
        {text.split("\n").map((line, index) => (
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
