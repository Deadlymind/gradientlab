# GradientLab

**Live site: [gradientlab.deadlymind.com](https://gradientlab.deadlymind.com)**

A free visual generator for CSS gradients, shadows, glass effects and shapes that runs entirely in the browser. There is no backend, database, authentication or paid API: every design is generated, parsed and exported on the user's device.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/gradientlab/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

One workspace with a tool switcher. Every tool has a live preview and copyable code.

- **Gradients**
  - Linear, radial and conic gradients, plus the repeating version of each
  - A draggable stop bar: click to add a stop, drag or use the arrow keys to move it, Delete to remove it, and set a colour and opacity per stop
  - Angle dial, radial shape, size and centre (the centre can be dragged on the preview)
  - Colour interpolation in sRGB, OKLCH or OKLAB, with the hue direction (shorter, longer, increasing, decreasing)
  - **Smooth**: bakes an OKLCH blend into extra eased stops, which removes the grey dead zone between opposite colours and works in every browser
  - Up to eight gradients layered on one element, with show, hide, reorder and duplicate
  - 24 presets and a random button
- **Mesh gradients**: draggable colour blobs built from layered radial gradients, exported as CSS, PNG or SVG
- **Box shadows**: any number of layers with offset, blur, spread, colour, opacity and inset; a smooth layered shadow generator that derives a realistic stack from one elevation value; a light-direction dial
- **Text**: layered text shadows with presets (soft, retro, neon, emboss, outline, long) and gradient text
- **Glassmorphism**: backdrop blur, saturation, tint, border and noise over five backdrops, with a browser-support note and the `-webkit-` prefix included
- **Shapes**: border radius by corner or as the 8-value blob form with draggable handles, and a clip-path editor (polygon with draggable points and 14 starter shapes, circle, ellipse, inset)
- **Output for every tool**: plain CSS, CSS custom properties and Tailwind CSS v4 arbitrary-value classes, plus SVG for gradients, meshes and clip paths. Copy buttons everywhere.
- **Image export**: gradients and meshes as PNG or SVG at any size up to 5120 × 5120 pixels. The PNG is drawn pixel by pixel by the app's own rasteriser, so it also covers conic gradients and OKLCH blending.
- **Paste CSS**: paste an existing `linear-gradient(...)`, `radial-gradient(...)`, `conic-gradient(...)`, `box-shadow` or `text-shadow` value and edit it visually
- **Contrast hint**: the WCAG contrast ratio of white and black text at the worst spot of a gradient
- **Favourites** saved in `localStorage`, **share links** that carry the design in the URL, and **undo and redo** (Ctrl+Z / Ctrl+Shift+Z, where a whole drag is one step)
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · Lucide icons · next-themes · Sonner

The colour maths, gradient rasteriser, CSS parser and SVG export are written for this project and have no runtime dependencies.

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/lab/?tool=mesh to open a specific tool (`gradient`, `mesh`, `shadow`, `text`, `glass` or `shape`).

### Scripts

| Script              | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `npm run dev`       | Starts the development server                                        |
| `npm run build`     | Builds the static site into `out/`, then runs `scripts/fix-export.mjs` |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                             |
| `npm run lint`      | Runs ESLint                                                          |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                        |
| `npm run check`     | Runs lint, type check and build together                             |

`node scripts/make-og.mjs` regenerates the Open Graph image at `public/og.png`.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://gradientlab.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/lab/` maps to `/lab/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/gradientlab`, add `basePath: "/gradientlab"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute asset paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

### A note on building on Windows

Next.js 16.5 writes the per-segment prefetch files of a static export into nested folders when the build runs on Windows (`lab\__next.X\lab\__PAGE__.txt` instead of `lab/__next.X.lab.__PAGE__.txt`). The browser then gets a 404 when it prefetches a link, and in-site navigation can land on an empty page. `scripts/fix-export.mjs` runs after every build (the npm `postbuild` script) and renames those files. On macOS and Linux it finds nothing to do.

## Project structure

```
src/
  app/
    (site)/               Landing page, the lab, FAQ and privacy (shared header and footer)
    layout.tsx            Root layout, metadata, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    lab/
      workspace.tsx       Tool switcher, toolbar, undo history, share links, autosave
      controls.tsx        Shared controls: slider field, colour field, angle dial, drag point
      gradient-tool.tsx   Stop bar, layer editor, presets, contrast hint
      mesh-tool.tsx, shadow-tool.tsx, text-tool.tsx, glass-tool.tsx, shape-tool.tsx
      code-panel.tsx      CSS, Variables, Tailwind and SVG tabs
      dialogs.tsx         Paste CSS, export image, favourites
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    lab/
      color.ts            Colour parsing, OKLab and OKLCH conversion, CSS-style interpolation, contrast
      gradient.ts         Gradient model, CSS output, smooth stops, PNG rasteriser, SVG export
      parse.ts            Parser for pasted gradients and shadows
      shadow.ts           Box and text shadow models, smooth layered shadow generator
      designs.ts          Mesh, text, glass, border radius and clip-path models
      presets.ts          Gradient, mesh and text presets, random generators
      output.ts           CSS, custom property, Tailwind and SVG output for every tool
      state.ts            Workspace state, share-link encoding, localStorage, input sanitising
scripts/
  fix-export.mjs          Post-build fix for static exports built on Windows
  make-og.mjs             Generates public/og.png
public/og.png             Open Graph image
```

Every design is a plain serialisable object and every edit is a pure function from the old state to the new one, so undo and redo are snapshots of previous states. History keeps the last 100 steps. Share links and stored data are treated as untrusted input: `state.ts` rebuilds them field by field, clamping numbers and accepting only `#rrggbb` colours and known keywords.

## Privacy

Nothing a user designs is sent anywhere. The app is static HTML, CSS and JavaScript. Three things are saved in `localStorage`: the light or dark theme preference, the design being worked on, and saved favourites. A share link stores the design in the link itself.

## Limitations

- Colours are stored as sRGB hex plus opacity. A pasted wide-gamut colour such as `oklch(0.7 0.3 150)` or `color(display-p3 ...)` is clipped to the nearest sRGB colour.
- The parser converts corner keywords such as `to top right` to the nearest 45° angle, replaces an explicit radial size (`radial-gradient(100px 50px, ...)`) with `farthest-corner`, and skips colour hints. Each case shows a warning.
- The `in oklch` and `in oklab` gradient syntax needs Chrome 111, Safari 16.2 or Firefox 127 and newer. Use Smooth for a result that works everywhere.
- SVG has no conic gradient, so conic gradients can be exported as PNG only. OKLCH and OKLAB blends are approximated in SVG with extra stops.
- `backdrop-filter` (glassmorphism) is not supported by very old browsers. They show the tint colour without the blur.
- Favourites live in one browser's `localStorage`. They are not synced between devices and are removed when site data is cleared.
