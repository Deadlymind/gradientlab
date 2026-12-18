export const siteConfig = {
  name: "GradientLab",
  tagline: "Free CSS gradient, shadow and glass generator",
  description:
    "Design CSS gradients, mesh gradients, layered box shadows, text effects, glassmorphism, border radius blobs and clip-path shapes visually. Copy CSS, custom properties or Tailwind classes, or export PNG and SVG. Free, and everything runs in your browser.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "css gradient generator",
    "mesh gradient generator",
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
  ],
};

export const navLinks = [
  { href: "/#tools", label: "Tools" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
