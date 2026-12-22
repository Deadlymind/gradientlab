export type Question = { q: string; a: string };

/** In the order in which people meet these things: making, moving, using, keeping. */
export const TOPICS: readonly { title: string; list: readonly Question[] }[] = [
  {
    title: "Gradients and colour",
    list: [
      {
        q: "Which kinds of gradient can I make?",
        a: "Linear, radial and conic gradients, plus their repeating versions. You can add, drag, recolour and remove colour stops, set an opacity for each stop, turn the angle dial, pick the radial shape, size and centre, and stack up to eight gradients on one element.",
      },
      {
        q: "What does the colour space setting do?",
        a: "It decides how the browser blends between two stops. sRGB is the classic behaviour and can pass through a dull grey between opposite colours such as blue and yellow. OKLCH and OKLAB are perceptual spaces that keep the blend vivid and even. In OKLCH you can also choose the hue direction: shorter, longer, increasing or decreasing. This uses the CSS “in oklch” syntax, which needs Chrome 111, Safari 16.2 or Firefox 127 and newer.",
      },
      {
        q: "What is the Smooth option?",
        a: "Smooth works out the OKLCH blend for you and writes it into the gradient as extra, eased colour stops in plain sRGB. You get the same clean result without the grey dead zone, and it works in every browser because no new syntax is involved. You choose how many stops are added and the easing curve.",
      },
      {
        q: "How are mesh gradients built?",
        a: "A mesh is a ground colour with up to twelve lamps on top. Each lamp is a radial gradient that fades from its colour to transparent. You drag the lamps over the light and set their colour, opacity and reach. Because it is ordinary CSS it needs no images, and you can also export it as a PNG or SVG at any size.",
      },
      {
        q: "How does the lab read a gradient out of a picture?",
        a: "It shrinks the picture, looks for the direction in which the colours change most evenly, and places three to five stops so that the gradient misses the picture by as little as possible. For a mesh it sets seven lamps one after the other, each where it corrects the most. All of that happens on your device, and transparent parts of the picture are left out.",
      },
      {
        q: "What does the contrast hint tell me?",
        a: "It samples your gradient and reports the WCAG contrast ratio of white text and black text at the worst spot. 4.5:1 passes level AA for body text and 3:1 passes for large text. If neither colour passes everywhere, keep text on the lighter or darker end, or put a semi-transparent layer behind it.",
      },
    ],
  },
  {
    title: "Movement and grain",
    list: [
      {
        q: "How do I make a gradient move?",
        a: "Turn on Motion, choose End, and change an angle, a place or a colour. The lab writes the way between the two states as CSS keyframes, with no script. Moving custom properties needs Chrome 85, Safari 16.4 or Firefox 128 and newer; older browsers show the start and jump to the end. For visitors who have asked their device for less motion, the code switches the movement off.",
      },
      {
        q: "What is grain for?",
        a: "Large, faint gradients can show stripes, because a screen only knows 256 steps of each colour. Fine grain hides them and looks a little like film. In CSS it is a small SVG filter written into the background, in a PNG it is drawn into the picture. For PNG files there is also dithering, which removes the stripes without any visible grain.",
      },
    ],
  },
  {
    title: "Shadows, glass and shapes",
    list: [
      {
        q: "How does the smooth layered shadow work?",
        a: "A single box-shadow looks flat. Real shadows are sharp and dark close to the object and wide and faint further away. Set one elevation value and GradientLab creates a stack of two to eight shadows whose offset and blur grow while their opacity falls. The light-direction dial decides which side the shadows fall on. Switch to manual layers to edit each layer, including spread and inset.",
      },
      {
        q: "Does glassmorphism work in every browser?",
        a: "The backdrop-filter property works in Chrome and Edge 76+, Firefox 103+ and Safari 9+. Safari before version 18 needs the -webkit- prefix, which the generated CSS includes. A browser without support shows only the tint colour, so pick a tint that keeps your text readable on its own.",
      },
      {
        q: "What is the 8-value border radius?",
        a: "border-radius accepts four horizontal radii, a slash, then four vertical radii. With percentages that add up to 100% along each edge you get organic blob shapes. Drag the four edge handles on the preview and GradientLab writes all eight values.",
      },
    ],
  },
  {
    title: "Getting it into your project",
    list: [
      {
        q: "Which output formats do I get?",
        a: "Every tool gives you plain CSS, a version built on CSS custom properties, and Tailwind CSS v4 arbitrary-value classes. Gradients, mesh gradients and clip-path shapes also have an SVG version, and gradients, meshes and shapes can be downloaded as a PNG or SVG at any size up to 5120 pixels per side. Shapes keep a transparent background.",
      },
      {
        q: "Can I edit CSS I already have?",
        a: "Yes. Choose Paste CSS and paste a gradient, box-shadow or text-shadow value, with or without the property name. GradientLab reads hex, rgb(), hsl(), named and modern colours, angles and keywords such as “to right”, stop positions, repeating gradients and several comma-separated layers, then opens the result in the visual editor. Values it cannot represent, such as a radial gradient with an explicit pixel size, are reported with a warning.",
      },
      {
        q: "Why is there no SVG for conic gradients?",
        a: "SVG has linear and radial gradients but no conic one, so a conic gradient cannot be written as SVG. Use the PNG export instead, which GradientLab draws pixel by pixel on your device.",
      },
    ],
  },
  {
    title: "Your work",
    list: [
      {
        q: "Does anything I design get uploaded?",
        a: "No. GradientLab is a static site with no backend. The CSS, the exports, the reading of pictures and your saved designs all come from code running in your own browser tab. Once the page has loaded you can go offline and keep working.",
      },
      {
        q: "How do saved designs and share links work?",
        a: "Saved designs stay in this browser, on this device. Clearing site data removes them, so export them to a file to keep a copy or to move them. A share link carries the whole design behind its # sign, a part that browsers do not send to any server. Anyone who opens the link gets an editable copy.",
      },
      {
        q: "Is there undo?",
        a: "Yes. Use the Undo and Redo buttons or press Ctrl+Z and Ctrl+Shift+Z (⌘ on a Mac). A whole drag counts as one step, and the last 100 steps are kept.",
      },
      {
        q: "Is GradientLab really free?",
        a: "Yes. Every tool is free with no account, no watermark, no export limit and no ads. There are no paid tiers.",
      },
    ],
  },
];
