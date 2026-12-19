import Link from "next/link";
import { ArrowRight, Blend, ClipboardPaste, Code2, Contrast, Heart, ImageDown, Keyboard, Layers, Link2, Lock, Rainbow, ShieldCheck, Undo2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { GRADIENT_PRESETS, presetDesign } from "@/lib/lab/presets";
import { encodeShare } from "@/lib/lab/state";
import { siteConfig } from "@/lib/site";

const tools = [
  {
    id: "gradient",
    title: "Gradients",
    text: "Linear, radial and conic, with a draggable stop bar, angle dial, repeating patterns, OKLCH blending and stacked layers.",
    demo: <div className="size-full rounded-lg" style={{ backgroundImage: "conic-gradient(from 210deg at 50% 50%, #5b2bff, #00c2ff, #b6ff3c, #ffd000, #ff3d8b, #5b2bff)" }} />,
  },
  {
    id: "mesh",
    title: "Mesh gradients",
    text: "Drag soft colour blobs around the canvas. The result is plain CSS made of layered radial gradients, exportable as PNG or SVG.",
    demo: (
      <div
        className="size-full rounded-lg"
        style={{
          backgroundColor: "#0b1026",
          backgroundImage: "radial-gradient(at 12% 18%, #5b2bff 0%, transparent 60%), radial-gradient(at 85% 12%, #00c2ff 0%, transparent 55%), radial-gradient(at 70% 90%, #b6ff3c 0%, transparent 50%), radial-gradient(at 10% 85%, #ff3d8b 0%, transparent 55%)",
        }}
      />
    ),
  },
  {
    id: "shadow",
    title: "Box shadows",
    text: "Set one elevation and get a realistic stack of soft shadows, aim the light, or edit every layer by hand, inset included.",
    demo: (
      <div className="grid size-full place-items-center rounded-lg bg-[#eef0f6]">
        <div className="size-14 rounded-xl bg-white" style={{ boxShadow: "0 1px 2px rgba(30,27,75,.09), 0 5px 10px rgba(30,27,75,.07), 0 12px 23px rgba(30,27,75,.06), 0 20px 41px rgba(30,27,75,.05), 0 32px 64px rgba(30,27,75,.03)" }} />
      </div>
    ),
  },
  {
    id: "text",
    title: "Text effects",
    text: "Layered text shadows with one-click neon, retro and emboss presets, plus gradient text that keeps its shadow.",
    demo: (
      <div className="grid size-full place-items-center rounded-lg bg-[#0b0b12]">
        <span className="text-4xl font-extrabold text-white" style={{ textShadow: "0 0 6px rgba(255,255,255,.9), 0 0 18px #ff2bd6, 0 0 42px #ff2bd6" }}>
          Aa
        </span>
      </div>
    ),
  },
  {
    id: "glass",
    title: "Glassmorphism",
    text: "Backdrop blur, saturation, tint, border and film grain over a choice of backdrops, with the Safari prefix written for you.",
    demo: (
      <div className="grid size-full place-items-center rounded-lg" style={{ backgroundImage: "linear-gradient(160deg, #2b1055 0%, #d53369 50%, #ffb347 100%)" }}>
        <div className="h-12 w-20 rounded-xl border border-white/40 bg-white/20 backdrop-blur-md" />
      </div>
    ),
  },
  {
    id: "shape",
    title: "Radius and clip-path",
    text: "Drag four handles for an 8-value blob radius, or move polygon points to build a clip-path. Fourteen starter shapes included.",
    demo: (
      <div className="bg-dots grid size-full place-items-center rounded-lg">
        <div className="bg-spectrum size-16" style={{ borderRadius: "34% 66% 38% 62% / 58% 42% 58% 42%" }} />
      </div>
    ),
  },
];

const extras = [
  { icon: Rainbow, title: "No grey dead zone", text: "Smooth mode bakes an OKLCH blend into eased stops that work in every browser." },
  { icon: Layers, title: "Layered gradients", text: "Stack up to eight gradients on one element and control each stop's opacity." },
  { icon: ClipboardPaste, title: "Paste and edit", text: "Paste an existing gradient or shadow value and keep working on it visually." },
  { icon: Code2, title: "Four output formats", text: "Plain CSS, custom properties, Tailwind v4 classes and SVG where it applies." },
  { icon: ImageDown, title: "PNG and SVG export", text: "Download gradients and meshes at any size up to 5120 pixels per side." },
  { icon: Contrast, title: "Contrast hint", text: "See the WCAG ratio for white and black text at your gradient's worst spot." },
  { icon: Heart, title: "Favourites", text: "Save designs in your browser and load them again later." },
  { icon: Link2, title: "Share links", text: "The whole design travels inside the link. No server keeps a copy." },
  { icon: Undo2, title: "Undo and redo", text: "A full history with Ctrl+Z. A whole drag counts as a single step." },
  { icon: Keyboard, title: "Keyboard friendly", text: "Every handle, dial and stop can be focused and moved with the arrow keys." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  description: siteConfig.description,
  url: siteConfig.url,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function HomePage() {
  const presets = GRADIENT_PRESETS.slice(0, 12).map((preset) => ({ ...preset, href: `/lab/?d=${encodeShare({ tool: "gradient", data: presetDesign(preset) })}` }));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="relative overflow-hidden border-b border-border/60">
        <div className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <p className="font-mono text-xs tracking-[0.14em] text-brand uppercase">Gradients · Shadows · Glass · Shapes</p>
            <h1 className="mt-4 text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Mix your CSS <span className="text-spectrum">by eye</span>, copy it by the line.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              GradientLab is a free visual generator for CSS gradients, mesh gradients, layered shadows, glass panels and shapes. Drag, tweak, then copy clean CSS, custom properties or Tailwind classes.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5 text-base">
                <Link href="/lab/">
                  Open the lab <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href="/#tools">See the tools</Link>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Lock className="size-4 text-brand" /> No sign-up
              </li>
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-brand" /> Nothing is uploaded
              </li>
              <li className="flex items-center gap-1.5">
                <WifiOff className="size-4 text-brand" /> Works offline
              </li>
            </ul>
          </div>

          <div className="relative" aria-hidden="true">
            <div className="rounded-3xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(30,27,75,.06),0_8px_16px_rgba(30,27,75,.06),0_24px_48px_rgba(30,27,75,.08)]">
              <div className="aspect-[16/10] rounded-2xl" style={{ backgroundImage: "linear-gradient(135deg in oklch, #5b2bff 0%, #00c2ff 55%, #b6ff3c 100%)", backgroundColor: "#00c2ff" }} />
              <div className="relative mx-3 mt-4 h-7 rounded-md border border-border" style={{ backgroundImage: "linear-gradient(90deg in oklch, #5b2bff 0%, #00c2ff 55%, #b6ff3c 100%)", backgroundColor: "#00c2ff" }}>
                {[
                  ["0%", "#5b2bff"],
                  ["55%", "#00c2ff"],
                  ["100%", "#b6ff3c"],
                ].map(([left, color]) => (
                  <span key={left} className="absolute top-full -mt-1.5 h-5 w-3.5 -translate-x-1/2 rounded-[4px] border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.45)]" style={{ left, background: color }} />
                ))}
              </div>
              <pre className="mt-7 overflow-hidden rounded-xl bg-muted/70 p-4 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap">
                <code>
                  <span className="text-muted-foreground">.hero {"{"}</span>
                  {"\n  "}background: <span className="text-brand">linear-gradient</span>({"\n    "}135deg in oklch,{"\n    "}#5b2bff 0%, #00c2ff 55%, #b6ff3c 100%{"\n  "});{"\n"}
                  <span className="text-muted-foreground">{"}"}</span>
                </code>
              </pre>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6" aria-labelledby="presets-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs tracking-[0.14em] text-brand uppercase">Specimens</p>
            <h2 id="presets-title" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Start from a preset
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">Pick one to open it in the lab, ready to edit.</p>
        </div>
        <ul className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {presets.map((preset) => (
            <li key={preset.name}>
              <Link href={preset.href} className="group block rounded-2xl border border-border bg-card p-1.5 outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring">
                <span className="block aspect-[4/3] rounded-xl" style={{ backgroundImage: preset.css }} />
                <span className="block truncate px-1.5 pt-2 pb-1 font-mono text-[11px] text-muted-foreground group-hover:text-foreground">{preset.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section id="tools" className="scroll-mt-16 border-y border-border/60 bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="font-mono text-xs tracking-[0.14em] text-brand uppercase">Six tools, one workspace</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Everything that is fiddly to write by hand</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tools.map((tool) => (
              <li key={tool.id}>
                <Link href={`/lab/?tool=${tool.id}`} className="group flex h-full flex-col rounded-2xl border border-border bg-card p-3 outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="h-36">{tool.demo}</div>
                  <div className="flex flex-1 flex-col px-2 pt-4 pb-2">
                    <h3 className="flex items-center gap-2 text-lg font-bold tracking-tight">
                      {tool.title}
                      <ArrowRight className="size-4 -translate-x-1 text-brand opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{tool.text}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20" aria-labelledby="extras-title">
        <p className="font-mono text-xs tracking-[0.14em] text-brand uppercase">Built in</p>
        <h2 id="extras-title" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          The details that save time
        </h2>
        <ul className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-5">
          {extras.map((item) => (
            <li key={item.title}>
              <item.icon className="size-5 text-brand" />
              <h3 className="mt-3 font-heading text-[15px] font-semibold">{item.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-border/60 bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-start">
          <div>
            <p className="font-mono text-xs tracking-[0.14em] text-brand uppercase">Private by design</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">Your designs never leave your device</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              GradientLab is a static site with no backend. CSS is generated, parsed and exported by your browser. Favourites live in local storage and share links carry the design inside the link itself.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/privacy/">Read the privacy policy</Link>
            </Button>
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <Blend className="size-5 text-brand" /> Common questions
            </h2>
            <dl className="mt-4 divide-y divide-border/70">
              {faqs.slice(0, 4).map((f) => (
                <div key={f.q} className="py-4">
                  <dt className="font-medium">{f.q}</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
                </div>
              ))}
            </dl>
            <Link href="/faq/" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
              All questions <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="bg-spectrum relative overflow-hidden rounded-3xl p-10 text-center sm:p-16">
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight text-[#0c0630] sm:text-5xl">Ready to mix something?</h2>
          <p className="mx-auto mt-4 max-w-xl text-[#0c0630]/80">Free forever, no account, and nothing to install.</p>
          <Button asChild size="lg" className="mt-8 h-11 bg-[#0c0630] px-6 text-base text-white hover:bg-[#0c0630]/90">
            <Link href="/lab/">
              Open the lab <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
