// What is copied or downloaded has to look like what stands on the stage. An empty page shows it, and every pixel is compared.
import { readFile } from "node:fs/promises";
import { type Page, expect, test } from "@playwright/test";
import { addressOf, copied, open } from "./lab";
import { report, settle } from "./site";

const [WIDE, HIGH] = [800, 500];
/** Where a box, a card, a shape or a text stands while it is compared. */
const AT = 60;

/** Leaves only the design to be seen, in a known size and at a whole pixel. The words on the glass are no part of its code. */
const ALONE = `
  html[data-alone] body * { visibility: hidden !important; transition: none !important; }
  html[data-alone] :is(.scene, .glow, .scene > [data-preview], .shape-fill) { visibility: visible !important; }
  html[data-alone] :is(.aim, .stage-note, .shape-ghost) { display: none !important; }
  html[data-alone] .scene { position: fixed !important; inset: 0 auto auto 0 !important; width: ${WIDE}px !important; height: ${HIGH}px !important; border-radius: 0 !important; }
  html[data-alone] :is(.shadow-box, .glass-card, .scene > .text-sample, .shape-box) { left: ${AT}px !important; top: ${AT}px !important; translate: none !important; scale: none !important; }
  html[data-alone] :is(.shadow-box, .glass-card) { width: 360px !important; height: 240px !important; }
  html[data-alone] .shape-box { width: 400px !important; }
  html[data-alone] .scene > .text-sample { max-width: none !important; }`;

const picture = (page: Page, width = WIDE, height = HIGH) => page.screenshot({ clip: { x: 0, y: 0, width, height } });

/** The design as it stands on the stage. */
const stage = async (page: Page, width = WIDE, height = HIGH): Promise<Buffer> => {
  await page.evaluate(() => document.documentElement.setAttribute("data-alone", ""));
  await page.waitForTimeout(150);
  const shown = await picture(page, width, height);
  await page.evaluate(() => document.documentElement.removeAttribute("data-alone"));
  return shown;
};

/** What lies below the design, as a style. */
const groundOf = (page: Page, part = ".scene") =>
  page.locator(part).evaluate((one) => {
    const style = getComputedStyle(one);
    return ["background-color", "background-image", "background-position", "background-size", "background-repeat"].map((name) => `${name}: ${style.getPropertyValue(name)}`).join("; ");
  });

/** An empty page with that ground, the code that was copied, and one element that uses it. */
const show = async (empty: Page, ground: string, css: string, inside: string, width = WIDE, height = HIGH) => {
  const attribute = ground.replaceAll('"', "&quot;");
  await empty.setContent(`<!doctype html><style>body { margin: 0 } .ground { position: relative; width: ${width}px; height: ${height}px; overflow: hidden } .place { position: absolute }</style><style>${css}</style><div class="ground" style="${attribute}">${inside}</div>`);
  await empty.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  await empty.waitForTimeout(150);
};

type Apart = { /** The largest difference of a colour channel, and where. */ worst: number; at: string; mean: number; /** Per cent of the pixels that are off by more than that. */ over2: number; over8: number; /** The largest difference between squares of 25 pixels, where single specks do not count. */ squares: number; /** How rough both of them are. */ rough: [number, number] };
const compare = (page: Page, one: Buffer, two: Buffer): Promise<Apart> =>
  page.evaluate(
    async (addresses) => {
      const [a, b] = await Promise.all(
        addresses.map(async (address) => {
          const image = await createImageBitmap(await (await fetch(address)).blob());
          const pen = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true });
          pen?.drawImage(image, 0, 0);
          return pen?.getImageData(0, 0, image.width, image.height) ?? new ImageData(1, 1);
        }),
      );
      const { width, height } = a;
      const SIDE = 25;
      const across = Math.ceil(width / SIDE);
      const squares = [a, b].map(() => new Float64Array(across * Math.ceil(height / SIDE) * 3));
      const counts = new Float64Array(squares[0].length / 3);
      let [worst, where, sum, over2, over8] = [width === b.width && height === b.height ? 0 : 999, 0, 0, 0, 0];
      const squareOf = (i: number) => Math.floor(Math.floor(i / width) / SIDE) * across + Math.floor((i % width) / SIDE);
      for (let i = 0; i < width * height; i++) {
        let most = 0;
        for (let c = 0; c < 3; c++) {
          const [x, y] = [a.data[i * 4 + c], b.data[i * 4 + c]];
          most = Math.max(most, Math.abs(x - y));
          sum += Math.abs(x - y);
          squares[0][squareOf(i) * 3 + c] += x;
          squares[1][squareOf(i) * 3 + c] += y;
        }
        counts[squareOf(i)]++;
        if (most > worst) [worst, where] = [most, i];
        if (most > 2) over2++;
        if (most > 8) over8++;
      }
      const means = squares.map((list) => list.map((value, i) => value / counts[Math.floor(i / 3)]));
      const rough = [a, b].map((image, n) => {
        let total = 0;
        for (let i = 0; i < width * height; i++) total += (image.data[i * 4 + 1] - means[n][squareOf(i) * 3 + 1]) ** 2;
        return Math.round(Math.sqrt(total / (width * height)) * 100) / 100;
      }) as [number, number];
      const share = (count: number) => Math.round((count / (width * height)) * 100_000) / 1000;
      return { worst, at: `${where % width}, ${Math.floor(where / width)}`, mean: Math.round((sum / (width * height * 3)) * 1000) / 1000, over2: share(over2), over8: share(over8), squares: Math.round(Math.max(...means[0].map((value, i) => Math.abs(value - means[1][i]))) * 100) / 100, rough };
    },
    [one, two].map((file) => `data:image/png;base64,${file.toString("base64")}`),
  );

/** What Tailwind makes of the classes of the lab: read off the output of version 4.3.3. */
const unclassed = (classes: string): string => {
  const plain: Record<string, string> = { "w-fit": "width: fit-content", "bg-none": "background-image: none", "bg-clip-text": "-webkit-background-clip: text; background-clip: text", "text-transparent": "color: transparent" };
  const named: Record<string, (value: string) => string> = {
    bg: (value) => `${/gradient\(|url\(/.test(value) ? "background-image" : "background-color"}: ${value}`,
    border: (value) => (/^[\d.]+px$/.test(value) ? `border-style: solid; border-width: ${value}` : `border-color: ${value}`),
    shadow: (value) => `box-shadow: ${value}`,
    rounded: (value) => `border-radius: ${value}`,
    text: (value) => `color: ${value}`,
    tracking: (value) => `letter-spacing: ${value}`,
    px: (value) => `padding-inline: ${value}`,
    py: (value) => `padding-block: ${value}`,
  };
  const behind: string[] = [];
  const lines = classes.split(" ").map((one) => {
    if (plain[one]) return plain[one];
    const [, own, ownValue, name, value] = /^(?:\[([\w-]+):(.+)\]|([\w-]+)-\[(.+)\])$/.exec(one) ?? [];
    if (own) return `${own}: ${ownValue.replaceAll("_", " ")}`;
    if (name?.startsWith("backdrop-")) return void behind.push(`${name.slice(9)}(${value})`);
    if (!named[name]) throw new Error(`Not a class that is known here: ${one}`);
    return named[name](value.replaceAll("_", " "));
  });
  return `.tw { ${[...lines, behind.length && `backdrop-filter: ${behind.join(" ")}`].filter(Boolean).join("; ")} }`;
};

/** The code in all the forms that a class can carry. */
const codesOf = async (page: Page): Promise<Record<"css" | "vars" | "tailwind", string>> => {
  const format = page.getByRole("combobox", { name: "Code format" });
  const codes = { css: "", vars: "", tailwind: "" };
  for (const [value, button] of [["vars", "Copy variables"], ["tailwind", "Copy Tailwind"], ["css", "Copy CSS"]] as const) {
    await format.selectOption(value);
    codes[value] = await copied(page, button);
  }
  return { ...codes, tailwind: unclassed(codes.tailwind) };
};
const classOf = (css: string) => /^\.([\w-]+) \{/m.exec(css)?.[1] ?? "";

/** The PNG and the SVG in exactly this size, as addresses. */
const drawn = async (page: Page, width: number, height: number, kinds: readonly ("PNG" | "SVG")[]): Promise<string[]> => {
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Width in pixels" }).fill(String(width));
  await page.getByRole("spinbutton", { name: "Height in pixels" }).fill(String(height));
  await page.getByRole("switch", { name: "Dithering" }).click();
  const found: string[] = [];
  for (const kind of kinds) {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: `Download ${kind}` }).click()]);
    found.push(`data:image/${kind === "SVG" ? "svg+xml" : "png"};base64,${(await readFile(await download.path())).toString("base64")}`);
  }
  await page.keyboard.press("Escape");
  return found;
};

/** Collects what is too far apart, so that one run tells everything, and leaves all the numbers beside the results. */
const notes = (name: string) => {
  const all: Record<string, Apart> = {};
  const wrong: string[] = [];
  return {
    note: (what: string, apart: Apart, fits: (apart: Apart) => boolean) => {
      all[what] = apart;
      if (!fits(apart)) wrong.push(`${what}: ${JSON.stringify(apart)}`);
    },
    done: () => {
      report(`pixels-${name.replace(/\W+/g, "-").toLowerCase()}`, all);
      expect(wrong).toEqual([]);
    },
  };
};
/** The same drawing, by the same browser. */
const same = ({ worst }: Apart) => worst <= 2;
/** Drawn by somebody else: a line of pixels along a hard edge may be shared out differently. */
const alike = ({ mean, over8, squares }: Apart) => mean <= 0.8 && over8 <= 0.8 && squares <= 4;
/** The colours are the same, and only the specks lie elsewhere. */
const grained = ({ squares, rough: [a, b] }: Apart) => squares <= 6 && Math.abs(a - b) <= 0.15 * Math.max(a, b) + 0.5;

const stop = (color: string, pos: number, alpha = 1, id = `s${pos}`) => ({ id, color, pos, alpha });
const RAINBOW = [stop("#5b2bff", 0), stop("#00c2ff", 55), stop("#b6ff3c", 100)];
const layer = (more: Record<string, unknown> = {}) => ({ id: "one", type: "linear", angle: 37, stops: RAINBOW, ...more });
const gradient = (...layers: unknown[]) => ({ layers });
const BLOBS = [
  { id: "a", x: 12, y: 18, color: "#5b2bff", alpha: 1, size: 60 },
  { id: "b", x: 85, y: 12, color: "#00c2ff", alpha: 0.6, size: 55 },
  { id: "c", x: 70, y: 104, color: "#b6ff3c", alpha: 1, size: 50 },
];

type Case = [name: string, tool: "gradient" | "mesh", design: Record<string, unknown>, kind?: { conic?: boolean; grain?: boolean }];
const LIGHTS: Case[] = [
  ["a plain one", "gradient", gradient(layer())],
  ...(["shorter", "longer", "increasing", "decreasing"] as const).map((hue): Case => [`OKLCH, hue ${hue}`, "gradient", gradient(layer({ space: "oklch", hue, stops: [stop("#ff3d8b", 5), stop("#0a84ff", 60, 0.7), stop("#ffd000", 95)] }))]),
  ["OKLab, round, outside its middle", "gradient", gradient(layer({ type: "radial", shape: "circle", size: "closest-corner", x: 24, y: 70, space: "oklab" }))],
  ["repeating, in pixels", "gradient", gradient(layer({ repeating: true, unit: "px", scale: 64, angle: 45, stops: [stop("#ffd000", 0), stop("#ffd000", 50, 1, "t"), stop("#16121f", 50, 1, "u"), stop("#16121f", 100)] }))],
  ["rings that repeat", "gradient", gradient(layer({ type: "radial", size: "farthest-side", repeating: true, scale: 30 }))],
  ["conic", "gradient", gradient(layer({ type: "conic", x: 40, y: 60, angle: 200 })), { conic: true }],
  ["conic, repeating, with hard edges", "gradient", gradient(layer({ type: "conic", repeating: true, scale: 25, stops: [stop("#ff3d8b", 0), stop("#ff3d8b", 50, 1, "t"), stop("#ffffff", 50, 1, "u"), stop("#ffffff", 100)] })), { conic: true }],
  ["see-through, in three layers", "gradient", gradient(layer({ id: "top", stops: [stop("#ff0000", 0, 0, "a1"), stop("#ff0000", 40, 0.8, "a2"), stop("#0000ff", 100, 0, "a3")] }), layer({ id: "mid", type: "radial", space: "oklch", stops: [stop("#00ff88", 0, 0.9, "b1"), stop("#ff00aa", 70, 0, "b2")] }), layer({ id: "low", space: "oklab", angle: 300, stops: [stop("#ffd000", 0, 0.3, "c1"), stop("#5b2bff", 100, 0.6, "c2")] }))],
  ["smooth", "gradient", gradient(layer({ smooth: true, smoothSteps: 6, ease: "ease-in-out", stops: [stop("#ffe600", 0), stop("#2b3cff", 100, 0.5)] }))],
  ["a veil", "gradient", { ...gradient(layer()), veil: { color: "#1b1430", alpha: 0.35 } }],
  ["grain and a veil", "gradient", { ...gradient(layer({ stops: [stop("#5b2bff", 0), stop("#ff3d8b", 100)] })), grain: { amount: 40, size: 1.5 }, veil: { color: "#ffffff", alpha: 0.2 } }, { grain: true }],
  ["a mesh", "mesh", { base: "#0b1026", blobs: BLOBS }],
  ["a mesh with grain", "mesh", { base: "#f4f1ff", blobs: BLOBS, grain: { amount: 25, size: 1 } }, { grain: true }],
];

for (const [name, tool, design, { conic = false, grain = false } = {}] of LIGHTS) {
  test(`copied and downloaded it looks as on the stage: ${name}`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await open(page, addressOf(tool, design));
    await page.addStyleTag({ content: ALONE });
    const [codes, files, ground, shown] = [await codesOf(page), await drawn(page, WIDE, HIGH, conic ? ["PNG"] : ["PNG", "SVG"]), await groundOf(page), await stage(page)];
    const empty = await context.newPage();
    await empty.setViewportSize({ width: 1280, height: 860 });
    const { note, done } = notes(`${tool} ${name}`);
    for (const [form, css] of Object.entries(codes)) {
      await show(empty, ground, css, `<div class="place ${classOf(css)}" style="inset: 0"></div>`);
      note(form, await compare(empty, shown, await picture(empty)), same);
    }
    for (const [i, file] of files.entries()) {
      await show(empty, ground, "", `<img class="place" style="left: 0; top: 0" src="${file}">`);
      note(i ? "SVG" : "PNG", await compare(empty, shown, await picture(empty)), grain && i ? grained : alike);
    }
    done();
  });
}

const MOVING: Case[] = [
  // Blended as plain RGB, also while the colours are on their way.
  ["to other colours", "gradient", { ...gradient(layer()), motion: { on: true, seconds: 4, ease: "linear", loop: "back", to: { s0: { color: "#ff3d8b" }, s100: { color: "#0a6f96" } } } }],
  ["turning, through other colours", "gradient", { ...gradient(layer({ space: "oklch" })), motion: { on: true, seconds: 6, ease: "ease-in-out", loop: "back", to: { one: { angle: 217 }, s0: { color: "#ff3d8b" }, s55: { pos: 30, alpha: 0.4 } } } }],
  ["smooth and repeating, from the start again", "gradient", { ...gradient(layer({ type: "radial", repeating: true, scale: 60, smooth: true })), motion: { on: true, seconds: 0.5, ease: "linear", loop: "again", to: { one: { x: 80, y: 20 }, s100: { color: "#ff9d00" } } } }],
  ["two layers with grain and a veil", "gradient", { ...gradient(layer({ id: "top", stops: [stop("#ff0000", 0, 0.7, "a1"), stop("#0000ff", 100, 0, "a2")] }), layer({ type: "conic" })), grain: { amount: 20, size: 2 }, veil: { color: "#000000", alpha: 0.2 }, motion: { on: true, seconds: 4, ease: "ease", loop: "back", to: { top: { angle: 120 }, one: { angle: 300, x: 20 }, a1: { alpha: 0 } } } }],
  ["a mesh, one time", "mesh", { base: "#0b1026", blobs: BLOBS, motion: { on: true, seconds: 3, ease: "ease-out", loop: "once", to: { base: { color: "#ffe9d2" }, a: { x: 60, y: 70, size: 40 }, b: { color: "#ff3d8b", alpha: 1 }, c: { x: 10 } } } }],
];

for (const [name, tool, design] of MOVING) {
  test(`copied it moves as on the stage: ${name}`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await open(page, addressOf(tool, design));
    await page.addStyleTag({ content: ALONE });
    const [css, ground] = [await copied(page), await groundOf(page)];
    expect(css).toContain("@keyframes");
    const empty = await context.newPage();
    await empty.setViewportSize({ width: 1280, height: 860 });
    await empty.emulateMedia({ reducedMotion: "no-preference" });
    const place = `<div class="place ${classOf(css)}" style="inset: 0"></div>`;
    await show(empty, ground, css, place);
    const { note, done } = notes(`moving ${name}`);
    const moment = page.locator(".transport input[type=range]");
    const pictures: Buffer[] = [];
    for (const at of [0, 0.2, 0.5, 0.8, 1]) {
      await moment.fill(String(at * 1000));
      // At both ends nothing is on its way, so there no more than a few pixels on a hard edge may be shared out differently.
      const shown = await stage(page);
      pictures.push(shown);
      await empty.evaluate((share) => {
        for (const one of document.getAnimations()) {
          one.pause();
          const length = Number(one.effect?.getTiming().duration);
          one.currentTime = Math.min(share * length, length - 0.001);
        }
      }, at);
      note(`at ${at}`, await compare(empty, shown, await picture(empty)), ({ mean, over2, over8 }) => mean <= 0.8 && over8 <= 0.8 && (at % 1 !== 0 || over2 <= 0.01));
    }
    if ((design.motion as { loop: string }).loop === "once") {
      await empty.evaluate(() => document.getAnimations().forEach((one) => one.finish()));
      note("over, and it stays there", await compare(empty, pictures[4], await picture(empty)), same);
    }
    // Whoever asks for less movement gets the start, and nothing that runs.
    await empty.emulateMedia({ reducedMotion: "reduce" });
    await show(empty, ground, css, place);
    expect(await empty.evaluate(() => document.getAnimations().length)).toBe(0);
    note("with less movement", await compare(empty, pictures[0], await picture(empty)), same);

    // A picture is that of the moment on the stage.
    await moment.fill("500");
    const [png] = await drawn(page, WIDE, HIGH, ["PNG"]);
    await show(empty, ground, "", `<img class="place" style="left: 0; top: 0" src="${png}">`);
    note("PNG of the middle", await compare(empty, pictures[2], await picture(empty)), alike);
    done();
  });
}

const SHADOWS = [{ id: "x", x: 6, y: 10, blur: 14, color: "#5b2bff", alpha: 0.6 }, { id: "y", x: -4, y: 2, blur: 0, color: "#ffb347", alpha: 1 }];
/** Letters that go far beyond their line, above, below and to the side. */
const WORDS = "Ẫgjpqy fÅ";
const text = (more: Record<string, unknown>) => ({ text: WORDS, fontSize: 72, weight: 800, font: "sans", letterSpacing: 0, color: "#1b1430", bg: "#ffffff", gradientOn: true, gradient: layer({ space: "oklch" }), shadows: [], ...more });
const glass = (more: Record<string, unknown>) => ({ blur: 14, saturation: 170, tint: "#ffffff", tintAlpha: 0.18, borderWidth: 1.5, borderAlpha: 0.5, radius: 22, noise: 0, shadow: true, ...more });
const shape = (clip: Record<string, unknown>) => ({ mode: "clip", clip });
const THINGS: [name: string, tool: "shadow" | "text" | "glass" | "shape", design: Record<string, unknown>][] = [
  ["a smooth shadow", "shadow", { mode: "smooth", elevation: 60, lightAngle: 40, smoothCount: 6, softness: 2, intensity: 0.5, shadowColor: "#1e1b4b", radius: 34 }],
  ["shadows by hand, one of them inside", "shadow", { mode: "layers", radius: 12, layers: [{ id: "p", x: 0, y: 12, blur: 30, spread: -6, color: "#ff3d8b", alpha: 0.5 }, { id: "q", x: 4, y: 4, blur: 0, spread: 2, color: "#000000", alpha: 0.3, inset: true }] }],
  ["gradient text", "text", text({})],
  ["gradient text with shadows", "text", text({ font: "serif", weight: 400, letterSpacing: 3, shadows: SHADOWS })],
  ["text in one colour with shadows", "text", text({ font: "mono", weight: 700, fontSize: 56, letterSpacing: -1.5, gradientOn: false, shadows: SHADOWS })],
  ...(["aurora", "sunset", "shapes", "grid", "gradient"] as const).map((backdrop, i) => [`glass on ${backdrop}`, "glass", glass({ backdrop, blur: 4 + i * 6, noise: i === 1 ? 0.2 : 0 })] as [string, "glass", Record<string, unknown>]),
  ["a blob", "shape", { mode: "radius", radius: { mode: "blob", top: 34, right: 42, bottom: 62, left: 58 } }],
  ["corners", "shape", { mode: "radius", radius: { mode: "corners", unit: "px", linked: false, tl: 0, tr: 40, br: 90, bl: 160 } }],
  ["a polygon", "shape", shape({ type: "polygon", points: [[50, 0], [100, 38], [82, 100], [18, 100], [0, 38]].map(([x, y], i) => ({ id: `p${i}`, x, y })) })],
  ["a circle", "shape", shape({ type: "circle", r: 40, cx: 40, cy: 55 })],
  ["an inset with round corners", "shape", shape({ type: "inset", top: 10, right: 20, bottom: 5, left: 8, round: 40 })],
];

for (const [name, tool, design] of THINGS) {
  test(`copied it looks as on the stage: ${name}`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await open(page, addressOf(tool, design));
    await page.addStyleTag({ content: ALONE });
    const [codes, ground, shown] = [await codesOf(page), await groundOf(page), await stage(page)];
    const files = tool === "shape" ? await drawn(page, 400, 400, ["PNG", "SVG"]) : [];
    const empty = await context.newPage();
    await empty.setViewportSize({ width: 1280, height: 860 });
    const { note, done } = notes(`${tool} ${name}`);
    // What the code leaves to the page: the size of the box, and its colour where that is only there to look at.
    const fill = tool === "shadow" ? await groundOf(page, ".shadow-box") : tool === "shape" ? await groundOf(page, ".shape-fill") : "";
    const size = { shadow: "width: 360px; height: 240px", glass: "box-sizing: border-box; width: 360px; height: 240px", shape: "width: 400px; height: 400px", text: "" }[tool];
    for (const [form, css] of Object.entries(codes)) {
      // Text gets as much room as it likes. Only a gradient has a rim around its letters, and brings it along.
      const inside =
        tool === "text"
          ? `<div class="place" style="left: ${AT}px; top: ${AT}px; width: 3000px${design.gradientOn ? "" : "; padding: calc(0.2 * 56px) calc(0.12 * 56px)"}"><div class="${classOf(css)}">${WORDS}</div></div>`
          : `<div class="place ${classOf(css)}" style="left: ${AT}px; top: ${AT}px; ${size}; ${fill.replaceAll('"', "&quot;")}"></div>`;
      await show(empty, ground, css, inside);
      note(form, await compare(empty, shown, await picture(empty)), same);
    }
    for (const [i, file] of files.entries()) {
      await show(empty, ground, "", `<img class="place" style="left: ${AT}px; top: ${AT}px" src="${file}">`);
      note(i ? "SVG" : "PNG", await compare(empty, shown, await picture(empty)), alike);
    }
    done();
  });
}

test("a gradient paints all of its letters, however far they go beyond their line", async ({ page, context }) => {
  const empty = await context.newPage();
  await empty.setViewportSize({ width: 1280, height: 860 });
  /** The box around everything dark. */
  const inked = async () => {
    const file = `data:image/png;base64,${(await picture(empty)).toString("base64")}`;
    return empty.evaluate(async (address) => {
      const image = await createImageBitmap(await (await fetch(address)).blob());
      const pen = new OffscreenCanvas(image.width, image.height).getContext("2d");
      pen?.drawImage(image, 0, 0);
      const { data } = pen?.getImageData(0, 0, image.width, image.height) ?? { data: [] };
      const box = { left: 9999, top: 9999, right: 0, bottom: 0 };
      for (let i = 0; i < data.length / 4; i++) {
        if (data[i * 4] > 120) continue;
        const [x, y] = [i % image.width, Math.floor(i / image.width)];
        box.left = Math.min(box.left, x);
        box.top = Math.min(box.top, y);
        box.right = Math.max(box.right, x);
        box.bottom = Math.max(box.bottom, y);
      }
      return box;
    }, file);
  };
  for (const [font, weight] of [["sans", 800], ["serif", 400], ["mono", 700]] as const) {
    await open(page, addressOf("text", text({ font, weight, fontSize: 120, gradient: layer({ stops: [stop("#000000", 0), stop("#000001", 100)] }) })));
    const css = await copied(page);
    const place = `<div class="place" style="left: 100px; top: 100px; width: 3000px"><div class="text">${WORDS}</div></div>`;
    await show(empty, "", css, place, 1200, 500);
    const painted = await inked();
    // The same words without a gradient, which nothing cuts off.
    await show(empty, "", `${css}\n.text { background: none !important; color: #000000 !important }`, place, 1200, 500);
    const whole = await inked();
    for (const side of ["left", "top", "right", "bottom"] as const) expect(Math.abs(painted[side] - whole[side]), `${font} ${weight}, ${side}: ${painted[side]} where the letters end at ${whole[side]}`).toBeLessThanOrEqual(1);
  }
});

/** The lowest contrast of a text colour with any pixel in these boxes, by the formulas of WCAG 2. */
const lowest = (page: Page, shown: Buffer, boxes: readonly number[][], ink: readonly number[]): Promise<number> =>
  page.evaluate(
    async ({ address, boxes, ink }) => {
      const image = await createImageBitmap(await (await fetch(address)).blob());
      const pen = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true });
      pen?.drawImage(image, 0, 0);
      const { data, width, height } = pen?.getImageData(0, 0, image.width, image.height) ?? new ImageData(1, 1);
      const share = Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      const light = (r: number, g: number, b: number) => 0.2126 * share[r] + 0.7152 * share[g] + 0.0722 * share[b] + 0.05;
      const text = light(ink[0], ink[1], ink[2]);
      let least = 21;
      for (const [left, top, right, bottom] of boxes)
        for (let y = Math.max(0, Math.round(top)); y < Math.min(height, bottom); y++)
          for (let x = Math.max(0, Math.round(left)); x < Math.min(width, right); x++) {
            const i = (y * width + x) * 4;
            const ground = light(data[i], data[i + 1], data[i + 2]);
            least = Math.min(least, Math.max(text, ground) / Math.min(text, ground));
          }
      return least;
    },
    { address: `data:image/png;base64,${shown.toString("base64")}`, boxes, ink },
  );

for (const [name, width, height] of [["window", 1440, 900], ["phone", 390, 844]] as const)
  test(`the contrast that the home page names is really there, ${name}`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "no-preference" });
      await page.goto("/");
      await settle(page, 1500);
      await page.addStyleTag({ content: "html[data-alone] body * { visibility: hidden !important; transition: none !important; } html[data-alone] .hero { visibility: visible !important; }" });
      for (const moments of [[0], Array.from({ length: 17 }, (_, i) => i / 16)]) {
        if (moments.length > 1) await page.getByRole("radio", { name: "Moving" }).check();
        const { says, ink, boxes } = await page.evaluate(() => {
          const range = document.createRange();
          return {
            says: Number(/([\d.]+):1/.exec(document.querySelector(".hero-measure")?.textContent ?? "")?.[1]),
            ink: (getComputedStyle(document.querySelector(".hero h1") ?? document.body).color.match(/\d+/g) ?? []).map(Number),
            boxes: [...document.querySelectorAll(".hero h1 span, .hero-words p")].map((part) => {
              range.selectNodeContents(part);
              const { left, top, right, bottom } = range.getBoundingClientRect();
              return [left, top, right, bottom];
            }),
          };
        });
        expect(boxes).toHaveLength(4);
        let least = 21;
        for (const at of moments) {
          await page.evaluate((share) => {
            for (const each of document.getAnimations()) {
              if (!(each instanceof CSSAnimation) || !each.animationName.endsWith("-moves")) continue;
              each.pause();
              each.currentTime = share * Number(each.effect?.getTiming().duration);
            }
          }, at);
          least = Math.min(least, await lowest(page, await stage(page, width, height), boxes, ink));
        }
        // "At least": never more than there is, and not much less either.
        const where = `${colorScheme}, ${moments.length > 1 ? "moving" : "still"}`;
        expect(says, where).toBeLessThanOrEqual(least);
        expect(says, where).toBeGreaterThan(least - 0.5);
      }
    }
  });

for (const scheme of ["light", "dark"] as const) {
  test(`the code of the home page is its light, ${scheme}`, async ({ page, context }) => {
    test.setTimeout(90_000);
    const size = { width: 1200, height: 800 };
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "no-preference" });
    await page.goto("/");
    // The lamps come on once, which takes a second.
    await settle(page, 1500);
    await page.addStyleTag({ content: "html[data-alone] body * { visibility: hidden !important; transition: none !important; } html[data-alone] .hero { visibility: visible !important; }" });
    const box = await page.locator(".hero").boundingBox();
    if (!box) throw new Error("No light");
    expect([box.x, box.y, box.width]).toEqual([0, 0, size.width]);
    const empty = await context.newPage();
    await empty.setViewportSize(size);
    await empty.emulateMedia({ reducedMotion: "no-preference" });
    const { note, done } = notes(`home ${scheme}`);
    const still = await copied(page);
    await show(empty, "", still, `<div class="place mesh" style="inset: 0"></div>`, box.width, box.height);
    note("still", await compare(empty, await stage(page, size.width, size.height), await picture(empty, size.width, size.height)), same);

    await page.getByRole("radio", { name: "Moving" }).check();
    const moving = await copied(page);
    expect(moving).toContain("@keyframes");
    await show(empty, "", moving, `<div class="place mesh" style="inset: 0"></div>`, box.width, box.height);
    const pictures: Buffer[] = [];
    for (const at of [0, 0.4, 0.9]) {
      for (const one of [page, empty])
        await one.evaluate((share) => {
          for (const each of document.getAnimations()) {
            if (!(each instanceof CSSAnimation) || !each.animationName.endsWith("-moves")) continue;
            each.pause();
            each.currentTime = share * Number(each.effect?.getTiming().duration);
          }
        }, at);
      pictures.push(await stage(page, size.width, size.height));
      note(`moving, at ${at}`, await compare(empty, pictures[pictures.length - 1], await picture(empty, size.width, size.height)), same);
    }
    done();
    // It does move.
    expect((await compare(empty, pictures[0], pictures[1])).mean).toBeGreaterThan(5);
  });
}
