<img src=".github/screenshot.jpg" alt="The lab of GradientLab: four coloured lamps light the whole window, with their reach on a long ruler below and the settings at the side" width="100%">

# GradientLab

Make gradients, shadows, glass and shapes for the web by moving the light itself, and take them away as CSS, Tailwind classes, SVG or PNG.

**[gradientlab.deadlymind.com](https://gradientlab.deadlymind.com)**

It runs entirely in the browser. There is no account and no server behind it, and nothing you make leaves your device.

## What it does

Six tools share one workspace. The design fills the window, and the settings lie at its edge.

| Tool | What you set | What you get |
| --- | --- | --- |
| Gradient | Up to eight linear, radial or conic layers, repeating or not, with up to 40 stops each | CSS, variables, Tailwind, SVG, PNG |
| Mesh | Up to twelve lamps that you drag around | CSS, variables, Tailwind, SVG, PNG |
| Box shadow | One height that becomes a stack of soft shadows, or up to twelve layers by hand | CSS, variables, Tailwind |
| Text | Text shadows, gradient text, neon, retro, emboss | CSS, variables, Tailwind |
| Glass | Blur, saturation, tint, edge and noise over five backdrops | CSS, variables, Tailwind |
| Shape | Blob radii, corners, and clip paths with up to 40 points | CSS, variables, Tailwind, SVG, PNG |

- **Colours that stay strong.** Blend in sRGB, OKLCH or OKLAB. *Smooth* writes the OKLCH blend as extra stops, so that it also works in browsers without the new syntax.
- **Movement.** Set a start and an end: other angles, places or colours. The export has the keyframes, and it stands still for visitors who ask for less motion.
- **A gradient from a picture.** Drop a photo and the lab finds the direction of its light and the three to five colours that rebuild it best, as a gradient and as a mesh.
- **Grain and dithering.** Grain is an inline SVG filter in the CSS and part of the PNG. Dithering keeps faint gradients in a PNG free of stripes.
- **A text check.** Lay a headline over the light, drag it to where your text will stand, and read its contrast at the worst spot, also while the light moves. If it is too low, one button adds the lightest veil that fixes it.
- **Paste CSS.** Paste a gradient, a `box-shadow`, a `text-shadow` or a whole style sheet with one in it, and go on by hand. Variables are looked up, the code of a mesh opens as a mesh, and whatever the lab cannot hold is named.
- **Saved designs.** Keep up to 500 with names, search them, and export or import them as a file. A link carries a whole design behind the `#`, which browsers do not send to the server.

Everything works with the keyboard. Press `?` in the app for the list, or `Ctrl K` to find a command.

## How it is built

Next.js as a static export, React and TypeScript with plain CSS. The colour maths, the CSS parser, the painter for PNG files and the reading of pictures are written for this app in `src/engine`, without a dependency and with their own tests. Large pictures are drawn in a worker, strip by strip.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests
npm run check      # lint, types and build
```

`/lab/?tool=mesh` opens a tool directly: `gradient`, `mesh`, `shadow`, `text`, `glass` or `shape`.

The browser tests in `e2e` run against the built site in `out/` on every push.

## Languages

The interface comes in 20 languages. English text in the source is the key, and the translations are in `public/locales`.
