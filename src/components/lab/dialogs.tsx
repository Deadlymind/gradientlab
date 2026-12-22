"use client";

import { useState } from "react";
import { Download, Heart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { locale, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { clipCss, radiusCss } from "@/lib/lab/designs";
import { type GradientLayer, gradientCss, layersToSvg, rasterize } from "@/lib/lab/gradient";
import { parseGradient, parseShadows } from "@/lib/lab/parse";
import { activeShadows, shadowCss } from "@/lib/lab/shadow";
import { type Favourite, TOOL_LABELS, type ToolData } from "@/lib/lab/state";
import { NumberInput, Segmented, downloadBlob, labelClass } from "./controls";
import { backdropStyle, glassStyle } from "./glass-tool";
import { meshBackground } from "./mesh-tool";
import { textStyle } from "./text-tool";

// --- Paste CSS ------------------------------------------------------------------------------

export type Pasted =
  | { kind: "gradient"; layers: GradientLayer[] }
  | { kind: "box" | "text"; shadows: NonNullable<ReturnType<typeof parseShadows>>["shadows"] };

const EXAMPLES: [string, string][] = [
  ["Linear gradient", "background: linear-gradient(to right, #ff7e5f, #feb47b);"],
  ["Radial gradient", "radial-gradient(circle at 30% 20%, hsl(280 90% 60%), rgb(20 20 60) 70%)"],
  ["Box shadow", "box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 12px 32px -4px rgba(0,0,0,.24), inset 0 1px 0 #fff;"],
  ["Text shadow", "text-shadow: 2px 2px 0 #ff0080, 4px 4px 0 #00c2ff;"],
];

type Target = "auto" | "gradient" | "box" | "text";

export function PasteDialog({ open, onOpenChange, onApply }: { open: boolean; onOpenChange: (open: boolean) => void; onApply: (pasted: Pasted) => void }) {
  useLocale();
  const [text, setText] = useState("");
  const [target, setTarget] = useState<Target>("auto");
  const [error, setError] = useState<string | null>(null);

  const apply = () => {
    const input = text.trim();
    if (!input) return setError("Paste a CSS value first.");
    const wantsGradient = target === "gradient" || (target === "auto" && /gradient\(/i.test(input));
    if (wantsGradient) {
      const parsed = parseGradient(input);
      if (!parsed) return setError("No gradient found. Paste something like linear-gradient(90deg, #f00, #00f).");
      onApply({ kind: "gradient", layers: parsed.layers });
      parsed.warnings.forEach((w) => toast.warning(<span translate="no">{w}</span>));
    } else {
      const parsed = parseShadows(input);
      if (!parsed) return setError("Could not read a shadow. Paste something like 0 4px 12px rgba(0, 0, 0, 0.2).");
      onApply({ kind: target === "box" || target === "text" ? target : parsed.kind, shadows: parsed.shadows });
      parsed.warnings.forEach((w) => toast.warning(<span translate="no">{w}</span>));
    }
    setError(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paste CSS</DialogTitle>
          <DialogDescription>Paste a gradient, box-shadow or text-shadow value (with or without the property name) and edit it visually.</DialogDescription>
        </DialogHeader>
        <Textarea
          dir="ltr"
          aria-label="CSS to parse"
          aria-invalid={error ? true : undefined}
          rows={6}
          spellCheck={false}
          className="font-mono text-xs"
          placeholder="linear-gradient(135deg, #5b2bff 0%, #00c2ff 100%)"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) apply();
          }}
        />
        {error ? (
          <p role="alert" translate="no" className="text-sm text-destructive">
            {t(error)}
          </p>
        ) : null}
        <div className="space-y-1.5">
          <span className={labelClass}>Read as</span>
          <Segmented label="Read as" className="max-[359px]:grid max-[359px]:grid-cols-2" value={target} options={[{ value: "auto", label: "Auto" }, { value: "gradient", label: "Gradient" }, { value: "box", label: "Box shadow" }, { value: "text", label: "Text shadow" }]} onChange={setTarget} />
        </div>
        <div className="space-y-1.5">
          <span className={labelClass}>Examples</span>
          <div className="flex flex-col items-start gap-1">
            {EXAMPLES.map(([label, example]) => (
              <button key={example} type="button" className="flex w-full min-w-0 items-baseline gap-2 rounded text-start text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setText(example)}>
                <span translate="no" className="max-w-1/2 shrink-0 font-medium">{t(label)}</span>
                <code dir="ltr" className="truncate">{example}</code>
              </button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={apply}>
            Parse and edit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// --- Export image ---------------------------------------------------------------------------

const SIZES: [string, number, number][] = [
  ["HD 1920 × 1080", 1920, 1080],
  ["4K 3840 × 2160", 3840, 2160],
  ["Square 1080", 1080, 1080],
  ["Story 1080 × 1920", 1080, 1920],
  ["Social card 1200 × 630", 1200, 630],
  ["Phone 1170 × 2532", 1170, 2532],
];

export function ExportDialog({ open, onOpenChange, layers, base, name }: { open: boolean; onOpenChange: (open: boolean) => void; layers: GradientLayer[]; base?: string; name: "gradient" | "mesh" }) {
  const [size, setSize] = useState({ w: 1920, h: 1080 });
  const [busy, setBusy] = useState(false);
  const svg = layersToSvg(layers, size.w, size.h, base);

  const filename = () => {
    const title = locale() === "en" ? name : t(TOOL_LABELS[name]);
    return `${title}-${size.w}x${size.h}`;
  };

  const savePng = () => {
    setBusy(true);
    // Give the button a frame to show its busy state before the pixels are computed.
    window.setTimeout(() => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = size.w;
        canvas.height = size.h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.putImageData(new ImageData(rasterize(layers, size.w, size.h, base), size.w, size.h), 0, 0);
        canvas.toBlob((blob) => {
          setBusy(false);
          if (!blob) return toast.error("The image could not be created. Try a smaller size.");
          downloadBlob(blob, `${filename()}.png`);
          toast.success("PNG downloaded");
        }, "image/png");
      } catch {
        setBusy(false);
        toast.error("The image could not be created. Try a smaller size.");
      }
    }, 30);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export image</DialogTitle>
          <DialogDescription>The image is drawn on your device at the exact pixel size you choose.</DialogDescription>
        </DialogHeader>
        <div dir="ltr" className="flex items-center gap-2">
          <NumberInput label="Width in pixels" className="w-20" value={size.w} min={16} max={5120} onChange={(w) => setSize((s) => ({ ...s, w: Math.round(w) }))} />
          <span className="text-muted-foreground">×</span>
          <NumberInput label="Height in pixels" className="w-20" value={size.h} min={16} max={5120} onChange={(h) => setSize((s) => ({ ...s, h: Math.round(h) }))} />
          <span className="font-mono text-xs text-muted-foreground">px</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SIZES.map(([label, w, h]) => (
            <Button key={label} type="button" size="xs" variant={size.w === w && size.h === h ? "default" : "secondary"} onClick={() => setSize({ w, h })}>
              {label}
            </Button>
          ))}
        </div>
        {svg === null ? <p className="text-xs text-muted-foreground">SVG is not available because conic gradients have no SVG equivalent.</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={svg === null} onClick={() => {
              if (!svg) return;
              downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${filename()}.svg`);
              toast.success("SVG downloaded");
            }}>
            <Download /> SVG
          </Button>
          <Button type="button" disabled={busy} onClick={savePng}>
            <Download /> {busy ? "Rendering…" : "PNG"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// --- Favourites -----------------------------------------------------------------------------

function Thumb({ item, userGradient }: { item: ToolData; userGradient: string }) {
  const frame = "relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-border";
  switch (item.tool) {
    case "gradient":
      return <div className={`${frame} bg-checker`}><div className="absolute inset-0" style={{ backgroundImage: gradientCss(item.data) }} /></div>;
    case "mesh":
      return <div className={frame} style={meshBackground(item.data)} />;
    case "shadow":
      return <div className={frame} style={{ background: item.data.canvasColor }}><div className="size-6" style={{ background: item.data.boxColor, borderRadius: Math.min(item.data.radius, 8), boxShadow: shadowCss(activeShadows(item.data)) }} /></div>;
    case "text":
      return <div className={frame} style={{ background: item.data.bg }}><span style={{ ...textStyle(item.data), fontSize: 22, letterSpacing: 0 }}>Aa</span></div>;
    case "glass":
      return <div className={frame} style={backdropStyle(item.data.backdrop, userGradient)}><div className="size-8" style={{ ...glassStyle(item.data), borderRadius: Math.min(item.data.radius, 8) }} /></div>;
    case "shape":
      return <div className={frame}><div className="size-9 bg-brand" style={item.data.mode === "radius" ? { borderRadius: radiusCss(item.data.radius) } : { clipPath: clipCss(item.data.clip) }} /></div>;
  }
}

export function FavouritesSheet({ open, onOpenChange, favourites, current, userGradient, onSave, onLoad, onDelete }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  favourites: Favourite[];
  current: ToolData;
  userGradient: string;
  onSave: (name: string) => void;
  onLoad: (item: Favourite) => void;
  onDelete: (id: string) => void;
}) {
  useLocale();
  const [name, setName] = useState("");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[22rem] max-w-full gap-0 sm:max-w-sm">
        <SheetHeader>
          <SheetTitle>Favourites</SheetTitle>
          <SheetDescription>Saved in this browser only. Clearing site data removes them.</SheetDescription>
        </SheetHeader>
        <form
          className="flex items-center gap-2 border-y border-border/70 px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(name.trim() || `${t(TOOL_LABELS[current.tool])} ${favourites.filter((f) => f.tool === current.tool).length + 1}`);
            setName("");
          }}
        >
          <Thumb item={current} userGradient={userGradient} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Input dir="auto" translate="no" aria-label={t("Name for this design")} placeholder={t(`Name this ${TOOL_LABELS[current.tool].toLowerCase()}`)} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" size="sm" className="h-auto min-h-8 w-full py-1 whitespace-normal">
              <Heart /> Save current design
            </Button>
          </div>
        </form>
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {favourites.length === 0 ? <p className="text-sm text-muted-foreground">Nothing saved yet. Designs you save appear here, ready to reload.</p> : null}
          <ul className="space-y-2">
            {favourites.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <Thumb item={item} userGradient={userGradient} />
                <div className="min-w-0 flex-1">
                  <div translate="no" dir="auto" className="truncate text-sm font-medium">{item.name || t("Untitled")}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{TOOL_LABELS[item.tool]}</div>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => onLoad(item)}>
                  Load
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" translate="no" aria-label={t("Delete {name}", { name: item.name || t("Untitled") })} onClick={() => onDelete(item.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
