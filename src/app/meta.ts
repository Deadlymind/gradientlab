import type { Metadata } from "next";

export const site = {
  name: "GradientLab",
  description:
    "Design CSS gradients, mesh gradients, layered box shadows, text effects, glassmorphism, border radius blobs and clip-path shapes visually. Copy CSS, custom properties or Tailwind classes, or export PNG and SVG. Free, and everything runs in your browser.",
  /** Both workflows set NEXT_PUBLIC_SITE_URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://gradientlab.deadlymind.com").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/gradientlab",
  keywords: [
    "css gradient generator",
    "animated gradient css",
    "mesh gradient generator",
    "gradient from image",
    "box shadow generator",
    "smooth shadow generator",
    "glassmorphism generator",
    "text shadow generator",
    "gradient text css",
    "border radius generator",
    "clip-path generator",
    "tailwind gradient generator",
    "oklch gradient",
    "conic gradient generator",
    "grainy gradient",
  ],
} as const;

const card = { url: "/social/en.png", width: 1200, height: 630, alt: "GradientLab — free CSS gradient, shadow and glass generator" };

/** Title, description and card of one page. The title is a whole text, because that is how it is translated. */
export function metaOf(path: string, title: string, description: string = site.description): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: site.name, title, description, url: path, images: [card] },
    twitter: { card: "summary_large_image", title, description, images: [card] },
  };
}
