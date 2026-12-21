"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useState } from "react";
import { ImageDown, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Output } from "@/lib/lab/output";
import { cn } from "@/lib/utils";
import { CopyButton } from "./controls";

const TABS = [
  { id: "css", label: "CSS" },
  { id: "vars", label: "Variables" },
  { id: "tailwind", label: "Tailwind" },
  { id: "svg", label: "SVG" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function CodePanel({ output, onExport }: { output: Output; onExport?: () => void }) {
  useLocale();
  const [wanted, setWanted] = useState<TabId>("css");
  const hasSvg = output.svg !== null || Boolean(output.notes.svg);
  const tab: TabId = wanted === "svg" && !hasSvg ? "css" : wanted;
  const code = tab === "css" ? output.css : tab === "vars" ? output.vars : tab === "tailwind" ? output.tailwind : (output.svg ?? "");
  const note = tab === "css" ? output.notes.css : tab === "tailwind" ? (output.notes.tailwind ?? "Tailwind CSS v4 arbitrary-value classes. Paste them into a class attribute.") : tab === "svg" ? output.notes.svg : "Custom properties you can theme or animate, plus a rule that uses them.";
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2">
        <div role="tablist" aria-label="Code format" className="flex flex-wrap gap-0.5">
          {TABS.filter((t) => t.id !== "svg" || hasSvg).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`code-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="code-panel"
              onClick={() => setWanted(t.id)}
              className={cn(
                "h-7 rounded-md px-2.5 font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                tab === t.id && "bg-foreground text-background hover:text-background",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="ms-auto flex flex-wrap gap-1.5">
          {onExport ? (
            <Button type="button" variant="outline" size="sm" onClick={onExport}>
              <ImageDown /> Export image
            </Button>
          ) : null}
          {code ? <CopyButton text={code} what={TABS.find((t) => t.id === tab)?.label} variant="default" /> : null}
        </div>
      </div>
      <div id="code-panel" role="tabpanel" aria-labelledby={`code-tab-${tab}`}>
        {code ? (
          <pre dir="ltr" data-code={tab} tabIndex={0} className="max-h-72 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            <code>{code}</code>
          </pre>
        ) : null}
        {note ? (
          <p className={cn("flex gap-2 px-4 pb-3 text-xs text-muted-foreground", !code && "pt-4")}>
            <Info className="mt-0.5 size-3.5 shrink-0" /> <span translate="no">{t(note)}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
