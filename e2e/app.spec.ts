// The lab as people use it: change the light, take the code, the picture or the link, and find everything again.
import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { type Download, type Locator, type Page, expect, test } from "@playwright/test";
import { TOOLS, addressOf, clipboard, copied, light, open, paintOf, tool } from "./lab";
import { png } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";

const drag = async (page: Page, part: Locator, dx: number, dy: number) => {
  const box = await part.boundingBox();
  if (!box) throw new Error("Nothing to drag");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
};
/** A double click as people do it, with time for the page to change in between. Or two separate presses. */
const pressTwice = async (page: Page, part: Locator, kind: "double" | "separate" = "double") => {
  // Waits until nothing lies over it any more, for example a message.
  await part.click({ trial: true });
  const box = await part.boundingBox();
  if (!box) throw new Error("Nothing to press");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (const clickCount of kind === "double" ? [1, 2] : [1, 1]) {
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
    await page.waitForTimeout(kind === "double" ? 200 : 700);
  }
};
/** Without any opacity all colours are the same, because browsers blend them multiplied by their opacity. */
const noted = (styles: string[]) => styles.map((style) => style.replace(/rgba\(\d+, \d+, \d+, 0\)/g, "transparent"));
/** The copied code, given to an element of its own, comes out exactly as the stage shows it. */
const paintsTheSame = async (page: Page, properties: string[]) => {
  const shown = noted(await light(page).evaluate((part, names) => names.map((name) => `${name}: ${getComputedStyle(part).getPropertyValue(name)}`), properties));
  const format = page.getByRole("combobox", { name: "Code format" });
  for (const [value, button] of [["vars", "Copy variables"], ["css", "Copy CSS"]] as const) {
    await format.selectOption(value);
    const painted = await page.evaluate(
      ([css, names]) => {
        const [style, probe] = [document.createElement("style"), document.createElement("div")];
        style.textContent = css;
        probe.className = /\.([\w-]+) \{/.exec(css)?.[1] ?? "";
        document.body.append(style, probe);
        const found = names.map((name) => `${name}: ${getComputedStyle(probe).getPropertyValue(name)}`);
        style.remove();
        probe.remove();
        return found;
      },
      [await copied(page, button), properties] as const,
    );
    expect(noted(painted), value).toEqual(shown);
  }
};
/** Opens a downloaded picture and reads some of its pixels, given in shares of its size. */
const pixels = async (page: Page, download: Download, places: [number, number][]) => {
  const bytes = await readFile(await download.path());
  return page.evaluate(
    async ([data, spots]) => {
      const image = await createImageBitmap(await (await fetch(data as string)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d");
      context?.drawImage(image, 0, 0);
      return { width: image.width, height: image.height, colours: (spots as [number, number][]).map(([x, y]) => [...(context?.getImageData(Math.floor(x * (image.width - 1)), Math.floor(y * (image.height - 1)), 1, 1).data ?? [])]) };
    },
    [`data:image/png;base64,${bytes.toString("base64")}`, places] as const,
  );
};
const near = (found: number[], wanted: number[], by = 6) => expect(found.every((value, i) => Math.abs(value - wanted[i]) <= by), `${found} is close to ${wanted}`).toBe(true);
const redToBlue = { name: "sea.png", mimeType: "image/png", buffer: png(160, 100, (x) => [255 - (x * 255) / 159, 40, (x * 255) / 159, 255]).buffer };

for (const size of ["desktop", "phone"] as const) {
  test(`a gradient on a ${size}: edit, undo, redo, copy, reload`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(sizes[size]);
    await open(page);
    const before = await paintOf(light(page));
    expect(before).toContain("135deg in oklch");
    expect(await copied(page)).toContain("linear-gradient(135deg in oklch, #5b2bff 0%, #00c2ff 55%, #b6ff3c 100%)");

    // A whole drag is one step, however many moves it had.
    await drag(page, page.getByRole("slider", { name: "Gradient angle" }).first(), 90, -60);
    const turned = await paintOf(light(page));
    expect(turned).not.toBe(before);
    await page.getByRole("button", { name: "Undo" }).click();
    expect(await paintOf(light(page))).toBe(before);
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
    await page.getByRole("button", { name: "Redo" }).click();
    expect(await paintOf(light(page))).toBe(turned);
    const code = await copied(page);
    expect(code).not.toContain("135deg");

    // Reloaded right after the last change: nothing is lost.
    await page.getByRole("slider", { name: "Gradient angle" }).first().focus();
    await page.keyboard.press("Shift+ArrowRight");
    const last = await paintOf(light(page));
    expect(last).not.toBe(turned);
    await page.reload();
    await settle(page);
    await expect.poll(() => paintOf(light(page))).toBe(last);
    expect(await overflow(page)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test("the stops: add, move, type, swap, reverse, mirror, space, remove", async ({ page }) => {
  await open(page, `/lab/`);
  const stops = page.locator(".stop");
  await expect(stops).toHaveCount(3);
  const strip = page.locator(".ruler-strip");
  const box = await strip.boundingBox();
  await strip.click({ position: { x: (box?.width ?? 0) * 0.25, y: 20 } });
  await expect(stops).toHaveCount(4);
  await expect(page.locator(".stop[data-chosen]")).toHaveAttribute("aria-valuenow", "25");

  // Arrows, with Shift in larger steps, and typing key by key with a decimal comma.
  await page.locator(".stop[data-chosen]").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator(".stop[data-chosen]")).toHaveAttribute("aria-valuenow", "36");
  const place = page.locator(".ruler-fields").getByRole("spinbutton", { name: "Position" });
  await place.click();
  await page.keyboard.type("12,5");
  await expect(place).toHaveValue("12,5");
  await expect(page.locator(".stop[data-chosen]")).toHaveAttribute("aria-valuenow", "12.5");
  await place.fill("400");
  await place.blur();
  await expect(place).toHaveValue("100");

  const colour = page.locator(".ruler-fields .colour-text");
  await colour.click();
  await page.keyboard.type("tomato");
  await expect(colour).toHaveValue("tomato");
  await colour.blur();
  await expect(colour).toHaveValue("#ff6347");

  await page.locator(".stop[data-chosen]").focus();
  await page.keyboard.press("Delete");
  await expect(stops).toHaveCount(3);
  await expect(page.locator(".stop[data-chosen]")).toBeFocused();

  const ops = page.locator(".bar");
  await ops.getByRole("button", { name: "Reverse" }).click();
  expect(await copied(page)).toContain("#b6ff3c 0%, #00c2ff 45%, #5b2bff 100%");
  await ops.getByRole("button", { name: "Space evenly" }).click();
  expect(await copied(page)).toContain("#b6ff3c 0%, #00c2ff 50%, #5b2bff 100%");
  await stops.first().focus();
  await ops.getByRole("button", { name: "Swap" }).click();
  expect(await copied(page)).toContain("#00c2ff 0%, #b6ff3c 50%, #5b2bff 100%");
  await ops.getByRole("button", { name: "Mirror" }).click();
  expect(await copied(page)).toContain("#00c2ff 0%, #b6ff3c 25%, #5b2bff 50%, #b6ff3c 75%, #00c2ff 100%");
});

for (const by of ["mouse", "finger"] as const) {
  test.describe(`with a ${by}`, () => {
    test.use({ hasTouch: by === "finger" });
    test("stops that lie in one place can all be taken", async ({ page }) => {
      const chosen = page.locator(".ruler-fields .colour-text");
      const lay = async (...colours: string[]) => {
        const stops = [["#ff0000", 0], ...colours.map((color) => [color, 50]), ["#0000ff", 100]].map(([color, pos], i) => ({ id: `s${i}`, color, pos, alpha: 1 }));
        await open(page, addressOf("gradient", { layers: [{ id: "one", type: "linear", angle: 90, stops }] }));
        const [line, stop] = [await page.locator(".ruler-line").boundingBox(), await page.locator(".stop").first().boundingBox()];
        if (!line || !stop) throw new Error("No line");
        const [x, y] = [line.x + line.width / 2, stop.y + stop.height / 2];
        return { x, y, press: (dx: number) => (by === "finger" ? page.touchscreen.tap(x + dx, y) : page.mouse.click(x + dx, y)) };
      };
      // A hard edge: every side of it takes the stop that paints this side.
      const { press, x, y } = await lay("#ff8800", "#00aa55");
      if (by === "mouse") await shoot(page, "lab-hard-edge");
      await press(-8);
      await expect(chosen).toHaveValue("#ff8800");
      await press(8);
      await expect(chosen).toHaveValue("#00aa55");
      // Pressed again in the same spot, the other one comes, and then this one again.
      await press(8);
      await expect(chosen).toHaveValue("#ff8800");
      await press(8);
      await expect(chosen).toHaveValue("#00aa55");
      await expect(page.locator(".stop")).toHaveCount(4);
      if (by === "mouse") {
        await page.mouse.move(x + 8, y);
        await page.mouse.down();
        await page.mouse.move(x + 60, y, { steps: 5 });
        await page.mouse.up();
        expect(await copied(page)).toMatch(/#ff8800 50%, #00aa55 5[1-9][\d.]*%/);
      }

      const three = await lay("#ff8800", "#ffffff", "#00aa55");
      for (const [dx, colour] of [[-12, "#ff8800"], [0, "#ffffff"], [12, "#00aa55"]] as const) {
        await three.press(dx);
        await expect(chosen).toHaveValue(colour);
      }
    });
  });
}

test("a mesh: lamps by mouse and by keyboard, added, chosen and removed", async ({ page }) => {
  await open(page, "/lab/?tool=mesh");
  await expect(page).toHaveURL(/\/lab\/$/);
  const lamps = page.locator(".stage .lamp");
  const count = await lamps.count();
  const before = await paintOf(light(page));
  await drag(page, lamps.first(), 120, 90);
  expect(await paintOf(light(page))).not.toBe(before);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await paintOf(light(page))).toBe(before);

  const stage = page.locator(".scene");
  await stage.dblclick({ position: { x: 500, y: 90 } });
  await expect(lamps).toHaveCount(count + 1);
  await expect(page.locator(".stage .lamp[data-selected]")).toHaveCount(1);
  await page.locator(".stage .lamp[data-selected]").focus();
  await page.keyboard.press("Delete");
  await expect(lamps).toHaveCount(count);
  await page.keyboard.press("ArrowDown");
  expect(await copied(page)).toMatch(/^\.mesh \{\n {2}background-color: #/);
});

test("movement: two states, run on the stage and written as keyframes", async ({ page }) => {
  await open(page);
  await page.locator(".group", { hasText: "Motion" }).locator("summary").click();
  await page.getByRole("switch", { name: "Move between two states" }).click();
  // It runs at once, and the handles are out of the way.
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(page.locator(".stage .lamp")).toHaveCount(0);
  const one = await paintOf(light(page));
  await expect.poll(() => paintOf(light(page))).not.toBe(one);

  await page.locator(".transport").getByRole("radio", { name: "Start" }).check();
  expect(await paintOf(light(page))).toContain("135deg");
  await page.locator(".transport").getByRole("radio", { name: "End" }).check();
  expect(await paintOf(light(page))).toContain("225deg");
  await page.locator(".ruler-fields .colour-text").fill("#ff0000");
  const code = await copied(page);
  expect(code).toContain("@property --gradient-angle");
  expect(code).toContain("@keyframes gradient-moves");
  expect(code).toContain("--gradient-angle: 225deg");
  expect(code).toContain("@media (prefers-reduced-motion: reduce)");
  expect(code).toContain("#5b2bff");

  // The copied code does on a page of its own what the stage shows.
  await page.setContent(`<style>${code}\n.gradient { height: 200px; animation-play-state: paused !important; animation-delay: -8s !important; animation-timing-function: linear !important }</style><div class="gradient"></div>`);
  expect(await page.locator(".gradient").evaluate((part) => getComputedStyle(part).getPropertyValue("--gradient-angle"))).toBe("225deg");
});

test("a picture becomes a gradient and a mesh", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Picture", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles(redToBlue);
  const use = page.getByRole("button", { name: /Use the gradient/ });
  await expect(use).toBeVisible();
  await use.click();
  const code = await copied(page);
  const [, angle, first, last] = /linear-gradient\((\d+)deg.*?(#[0-9a-f]{6}) 0%.*(#[0-9a-f]{6}) 100%/.exec(code) ?? [];
  // From red to blue or from blue to red, but level in any case.
  expect(["90", "270"]).toContain(angle);
  const ends = angle === "90" ? [first, last] : [last, first];
  near([1, 3, 5].map((at) => Number.parseInt(ends[0].slice(at, at + 2), 16)), [255, 40, 0], 40);
  near([1, 3, 5].map((at) => Number.parseInt(ends[1].slice(at, at + 2), 16)), [0, 40, 255], 40);
  await page.getByRole("button", { name: /Use the mesh/ }).click();
  await expect(page.getByRole("radio", { name: "Mesh", exact: true })).toBeChecked();
});

/** A photo that runs from red to blue, from left to right. */
const photo = async (page: Page, width: number, height: number): Promise<Buffer> => {
  const bytes = await page.evaluate(
    async ([w, h]) => {
      const canvas = new OffscreenCanvas(w, h);
      const pen = canvas.getContext("2d");
      if (!pen) throw new Error("No canvas");
      const fill = pen.createLinearGradient(0, 0, w, 0);
      fill.addColorStop(0, "#ff2800");
      fill.addColorStop(1, "#0028ff");
      pen.fillStyle = fill;
      pen.fillRect(0, 0, w, h);
      const file = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
      return btoa(Array.from(new Uint8Array(await file.arrayBuffer()), (byte) => String.fromCharCode(byte)).join(""));
    },
    [width, height] as const,
  );
  return Buffer.from(bytes, "base64");
};
/** The same photo as from a camera held upright: its data say that it has to be turned by a quarter to the right. */
const turned = (jpeg: Buffer): Buffer => {
  const note = Buffer.from([0xff, 0xe1, 0, 34, ...Buffer.from("Exif\0\0MM"), 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([jpeg.subarray(0, 2), note, jpeg.subarray(2)]);
};

test("photos that were turned, that are very large, and that are none", async ({ page }) => {
  test.setTimeout(60_000);
  await open(page);
  const file = page.locator('input[type="file"]');
  const shown = page.locator(".plate img").first();
  let last: string | null = null;
  const read = async (name: string, buffer: Buffer) => {
    await file.setInputFiles({ name, mimeType: "image/jpeg", buffer });
    await expect.poll(() => shown.getAttribute("src"), { timeout: 20_000 }).not.toBe(last);
    last = await shown.getAttribute("src");
    await page.getByRole("button", { name: /Use the gradient/ }).click({ timeout: 20_000 });
    const css = await copied(page);
    const [, angle, from, to] = /linear-gradient\((\d+)deg.*?(#[0-9a-f]{6}).*(#[0-9a-f]{6}) [\d.]+%\)/.exec(css) ?? [];
    const red = (colour = "#000000") => parseInt(colour.slice(1, 3), 16) > parseInt(colour.slice(5, 7), 16);
    // From red to blue, whichever end it was written from.
    return ((Number(angle) + (red(from) ? 0 : 180)) % 360) + (red(from) === red(to) ? 1000 : 0);
  };
  expect(Math.abs((await read("flat.jpg", await photo(page, 160, 100))) - 90)).toBeLessThanOrEqual(5);
  // Turned, the red side is at the top.
  expect(Math.abs((await read("upright.jpg", turned(await photo(page, 160, 100)))) - 180)).toBeLessThanOrEqual(5);
  // 24 megapixels.
  expect(Math.abs((await read("large.jpg", await photo(page, 6000, 4000))) - 90)).toBeLessThanOrEqual(5);

  const before = await copied(page);
  await file.setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await expect(page.locator(".plate")).toContainText("This picture could not be opened.");
  expect(await copied(page)).toBe(before);
});

test("a picture with little to see, a tiny one, and one with two flat colours", async ({ page }) => {
  await open(page);
  const shown = page.locator(".plate img").first();
  let last: string | null = null;
  const read = async (width: number, height: number, paint: (x: number, y: number) => [number, number, number, number]) => {
    await page.locator('input[type="file"]').setInputFiles({ name: "small.png", mimeType: "image/png", buffer: png(width, height, paint).buffer });
    await expect.poll(() => shown.getAttribute("src")).not.toBe(last);
    last = await shown.getAttribute("src");
    await page.getByRole("button", { name: /Use the gradient/ }).click();
    const css = await copied(page);
    expect(css).not.toMatch(/nan/i);
    return [...css.matchAll(/#([0-9a-f]{6}) ([\d.]+)%/g)].map(([, hex, pos]) => ({ rgb: [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)), pos: Number(pos) }));
  };
  // Only a strip at the lower end can be seen, so only its colour is in the picture.
  for (const { rgb } of await read(160, 100, (_, y) => (y > 96 ? [255, 90, 0, 255] : [0, 0, 0, 0]))) near(rgb, [255, 90, 0], 12);
  // Red above blue, one pixel each.
  const dots = await read(1, 2, (_, y) => (y ? [0, 0, 255, 255] : [255, 0, 0, 255]));
  near(dots[0].rgb, [255, 0, 0], 25);
  near(dots[dots.length - 1].rgb, [0, 0, 255], 25);
  const flat = await read(200, 200, (x) => (x < 100 ? [20, 90, 200, 255] : [250, 200, 40, 255]));
  near(flat[0].rgb, [20, 90, 200], 25);
  near(flat[flat.length - 1].rgb, [250, 200, 40], 25);
  // The edge between them stays an edge.
  expect(Math.min(...flat.slice(1).map(({ pos }, i) => pos - flat[i].pos))).toBeLessThan(6);
});

test.describe("without a connection", () => {
  test.use({ serviceWorkers: "allow" });
  test("the lab still reads a picture, draws a PNG and opens every tool", async ({ page, context }) => {
    test.setTimeout(90_000);
    await open(page);
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", undefined, { timeout: 50_000 });
    await context.setOffline(true);
    const problems = watch(page);
    await page.reload();
    await settle(page);
    await page.locator('input[type="file"]').setInputFiles(redToBlue);
    await page.getByRole("button", { name: /Use the gradient/ }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Image", exact: true }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PNG" }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    await page.keyboard.press("Escape");
    for (const name of TOOLS) {
      await tool(page, name);
      await copied(page);
    }
    expect(problems.filter((problem) => problem.startsWith("error:"))).toEqual([]);
  });
});

test("a PNG and an SVG in the size that was asked for", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Paste CSS" }).click();
  await page.getByRole("textbox", { name: "CSS to parse" }).fill("linear-gradient(90deg, #ff0000 0%, #ff0000 50%, #0000ff 50%, #0000ff 100%)");
  await page.keyboard.press("Control+Enter");
  await page.getByRole("button", { name: "Image", exact: true }).click();
  const wide = page.getByRole("spinbutton", { name: "Width in pixels" });
  await wide.fill("200");
  await page.getByRole("spinbutton", { name: "Height in pixels" }).fill("80");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PNG" }).click()]);
  expect(download.suggestedFilename()).toBe("gradient-200x80.png");
  const { width, height, colours } = await pixels(page, download, [[0, 0], [0.48, 1], [0.52, 0], [1, 1]]);
  expect([width, height]).toEqual([200, 80]);
  expect(colours).toEqual([[255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255], [0, 0, 255, 255]]);
  const [drawing] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download SVG" }).click()]);
  const text = await readFile(await drawing.path(), "utf8");
  expect(text).toContain('viewBox="0 0 200 80"');
  expect(text).toContain("linearGradient");
});

test("nothing gets lost: closed right after the first change, and after everything was undone", async ({ page }) => {
  await open(page);
  const start = await paintOf(light(page));
  // The first change this browser ever keeps, and the page goes at once.
  await page.getByRole("slider", { name: "Gradient angle" }).first().focus();
  await page.keyboard.press("Shift+ArrowRight");
  await page.reload();
  await settle(page);
  const kept = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const request = indexedDB.open("loadout");
        request.onsuccess = () => {
          const all = request.result.transaction("drafts").objectStore("drafts").getAllKeys();
          all.onsuccess = () => resolve(all.result.join());
        };
      }),
  );
  await expect.poll(() => paintOf(light(page)), `the store holds: ${kept}`).toContain("150deg");

  await page.getByRole("button", { name: "Reverse" }).click();
  await page.getByRole("combobox", { name: "Code format" }).selectOption("tailwind");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(900);
  await page.reload();
  await settle(page);
  // What was undone stays undone.
  await expect.poll(() => paintOf(light(page))).toBe(start.replace("135deg", "150deg"));
  await expect(page.getByRole("button", { name: "Copy Tailwind" })).toBeVisible();
});

test("a lamp in the corner below the name can be taken again", async ({ page }) => {
  await open(page, "/lab/?tool=mesh");
  const lamp = page.locator(".stage .lamp").first();
  const middle = async (part: Locator) => {
    const box = await part.boundingBox();
    if (!box) throw new Error("Nothing to see");
    return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  };
  const name = await middle(page.locator(".top-start"));
  const start = await middle(lamp);
  await drag(page, lamp, name.x + 60 - start.cx, name.cy - start.cy);
  const now = await middle(lamp);
  expect(now.cx > name.x && now.cx < name.x + name.width && now.cy > name.y && now.cy < name.y + name.height, "the lamp stands behind the name").toBe(true);
  await drag(page, lamp, 300, 240);
  const then = await middle(lamp);
  expect(Math.abs(then.cx - now.cx - 300) < 8 && Math.abs(then.cy - now.cy - 240) < 8, "it follows the pointer").toBe(true);
});

test("a shape leaves as a picture with nothing around it", async ({ page }) => {
  await open(page, "/lab/?tool=shape");
  await page.getByRole("radio", { name: "Clip-path" }).check();
  await page.getByRole("button", { name: "Rhombus" }).click();
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Width in pixels" }).fill("120");
  await page.getByRole("spinbutton", { name: "Height in pixels" }).fill("60");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PNG" }).click()]);
  expect(download.suggestedFilename()).toBe("shape-120x60.png");
  const { width, height, colours } = await pixels(page, download, [[0.05, 0.05], [0.95, 0.05], [0.5, 0.5], [0.05, 0.95], [0.5, 0.06], [0.95, 0.95]]);
  expect([width, height]).toEqual([120, 60]);
  expect(colours.map((colour) => colour[3])).toEqual([0, 0, 255, 0, 255, 0]);
  const [drawing] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download SVG" }).click()]);
  expect(await readFile(await drawing.path(), "utf8")).toMatch(/<clipPath id="shape-\w+"><path d="M60 0L120 30L60 60L0 30Z"\/><\/clipPath>/);

  // Text can only be drawn by a browser. The button says so.
  await tool(page, "Text");
  await expect(page.locator(".plate")).toHaveCount(0);
  await page.getByRole("button", { name: "Image", exact: true }).click({ force: true });
  await expect(page.locator(".k-toasts")).toContainText("Only a gradient, a mesh or a shape can be exported as an image.");
});

test("a sample text always fits on the stage", async ({ page }) => {
  await page.setViewportSize(sizes.phone);
  await open(page, "/lab/?tool=text");
  const inside = async () => {
    const [stage, sample] = await Promise.all([page.locator(".stage").boundingBox(), page.locator(".text-sample").boundingBox()]);
    if (!stage || !sample) return false;
    return sample.x >= stage.x && sample.x + sample.width <= stage.x + stage.width && sample.y >= stage.y && sample.y + sample.height <= stage.y + stage.height;
  };
  await expect.poll(inside).toBe(true);
  await expect(page.locator(".stage-note")).toContainText("so that all of it fits");
  await page.getByRole("textbox", { name: "Sample text" }).fill("Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen");
  await expect.poll(inside).toBe(true);
  await page.getByRole("textbox", { name: "Sample text" }).fill("Hi");
  await expect(page.locator(".stage-note")).toHaveCount(0);
  // The code keeps the size that was set.
  expect(await copied(page)).toContain("800 120px/1.1");
});

test("designs are saved with a name, found, renamed, deleted, brought back, exported and imported", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Control+s");
  await page.getByRole("textbox", { name: "Name for this design" }).fill("Sea at noon");
  await page.keyboard.press("Enter");
  const shelf = page.locator(".shelf");
  await expect(shelf.getByText("Sea at noon")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".plate")).toHaveCount(0);
  await tool(page, "Glass");
  await page.reload();
  await settle(page);
  await expect(page.getByRole("radio", { name: "Glass", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await shelf.getByRole("button", { name: /Sea at noon/ }).first().click();
  await expect(page.getByRole("radio", { name: "Gradient", exact: true })).toBeChecked();

  // Changed after it was saved, it can be saved over, and that can be taken back.
  await expect(page.getByRole("button", { name: /^Update/ })).toHaveCount(0);
  await page.locator(".bar").getByRole("button", { name: "Reverse" }).click();
  await page.getByRole("button", { name: "Update “Sea at noon”" }).click();
  await expect(page.locator(".k-toasts")).toContainText("Updated “Sea at noon”");
  await expect(page.getByRole("button", { name: /^Update/ })).toHaveCount(0);
  await page.locator(".k-toast", { hasText: "Updated" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Update “Sea at noon”" })).toBeVisible();

  await shelf.getByRole("button", { name: "Rename Sea at noon" }).click();
  await page.keyboard.type("Sea at night");
  await page.keyboard.press("Enter");
  await expect(shelf.getByText("Sea at night")).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export all" }).click()]);
  const exported = await readFile(await file.path(), "utf8");
  expect(JSON.parse(exported)).toMatchObject({ app: "gradientlab", designs: [{ name: "Sea at night", tool: "gradient" }] });

  await shelf.getByRole("button", { name: "Delete Sea at night" }).click();
  await expect(shelf).toHaveCount(0);
  await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
  await expect(shelf.getByText("Sea at night")).toBeVisible();
  await shelf.getByRole("button", { name: "Delete Sea at night" }).click();
  await expect(shelf).toHaveCount(0);
  await page.locator('input[type="file"]').setInputFiles({ name: "designs.json", mimeType: "application/json", buffer: Buffer.from(exported) });
  await expect(shelf.getByText("Sea at night")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "other.json", mimeType: "application/json", buffer: Buffer.from('{"a":1}') });
  await expect(page.locator(".k-toasts")).toContainText("There are no designs from GradientLab in this file.");
});

test("pasted CSS opens where it belongs, and what cannot be read is said", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Paste CSS" }).click();
  const field = page.getByRole("textbox", { name: "CSS to parse" });
  await field.fill("nothing to see here");
  await page.getByRole("button", { name: "Edit this CSS" }).click();
  await expect(page.locator(".problem")).toBeVisible();
  await field.fill("box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 12px 32px -4px rgba(0,0,0,.24)");
  await page.getByRole("button", { name: "Edit this CSS" }).click();
  await expect(page.getByRole("radio", { name: "Box shadow", exact: true })).toBeChecked();
  expect(await copied(page)).toContain("0 12px 32px -4px rgba(0, 0, 0, 0.24)");

  // Pasted anywhere on the page, it is offered in the same place.
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "radial-gradient(circle at 20% 30%, #ff0 0%, #00f 100%)");
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(field).toHaveValue(/radial-gradient/);
  await page.getByRole("button", { name: "Edit this CSS" }).click();
  expect(await copied(page)).toContain("radial-gradient(circle at 20% 30%, #ffff00 0%, #0000ff 100%)");
});

test("the lab reads its own code back, and says what a long file or a foreign rule loses", async ({ page }) => {
  await open(page);
  const random = page.getByRole("button", { name: "Random", exact: true });
  const format = page.getByRole("combobox", { name: "Code format" });
  const field = page.getByRole("textbox", { name: "CSS to parse" });
  const edit = page.getByRole("button", { name: "Edit this CSS" });
  await tool(page, "Mesh");
  await random.click();
  const css = await copied(page);
  await format.selectOption("vars");
  const variables = await copied(page, "Copy variables");
  expect(variables).toContain("var(--");
  await format.selectOption("css");
  await random.click();
  expect(await copied(page)).not.toBe(css);
  await tool(page, "Glass");
  await page.getByRole("button", { name: "Paste CSS" }).click();
  await field.fill(variables);
  await edit.click();
  await expect(page.getByRole("radio", { name: "Mesh", exact: true })).toBeChecked();
  expect(await copied(page)).toBe(css);

  const sheet = `.a { background: linear-gradient(90deg, #f00, #00f); background-size: 400% 400%; }\n`;
  await page.locator('input[type="file"]').setInputFiles({ name: "site.css", mimeType: "text/css", buffer: Buffer.from(sheet + ".b { color: red }\n".repeat(12_000)) });
  await expect(page.locator(".problem")).toContainText("only its beginning was read");
  await expect(field).toHaveValue(/^\.a \{ background: linear-gradient/);
  await edit.click();
  await expect(page.locator(".problem")).toHaveText("Left out, so it may look different here: background-size");
  expect(await copied(page)).toContain("linear-gradient(90deg, #ff0000 0%, #0000ff 100%)");
});

test("the lab reads the Tailwind classes that it wrote", async ({ page }) => {
  await open(page, "/lab/?preset=Dusk");
  const format = page.getByRole("combobox", { name: "Code format" });
  const css = await copied(page);
  await format.selectOption("tailwind");
  const classes = await copied(page, "Copy Tailwind");
  expect(classes).toMatch(/^bg-\[linear-gradient\(/);
  await format.selectOption("css");
  await page.getByRole("button", { name: "Random", exact: true }).click();
  expect(await copied(page)).not.toBe(css);
  await page.getByRole("button", { name: "Paste CSS" }).click();
  await page.getByRole("textbox", { name: "CSS to parse" }).fill(classes);
  await page.getByRole("button", { name: "Edit this CSS" }).click();
  expect(await copied(page)).toBe(css);
});

test("the message names what a form has to leave out", async ({ page }) => {
  const stops = [{ id: "a", color: "#5b2bff", alpha: 1, pos: 0 }, { id: "b", color: "#ff3d8b", alpha: 1, pos: 100 }];
  await open(page, addressOf("gradient", { layers: [{ id: "one", type: "linear", angle: 90, stops }], grain: { amount: 30, size: 1 }, motion: { on: true, seconds: 4, to: { one: { angle: 200 } } } }));
  const format = page.getByRole("combobox", { name: "Code format" });
  const message = page.locator(".k-toast", { hasText: "copied" });
  // The CSS holds all of it, so there is nothing to say.
  expect(await copied(page)).toContain("feTurbulence");
  await expect(message).toContainText("CSS copied");
  await expect(message).not.toContainText("still design");
  for (const [value, button] of [["tailwind", "Copy Tailwind"], ["vars", "Copy variables"], ["svg", "Copy SVG"]] as const) {
    await format.selectOption(value);
    expect(await copied(page, button)).not.toContain("@keyframes");
    await expect(message).toContainText("This is the still design");
  }
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await format.selectOption("tailwind");
  await expect(page.locator(".plate")).toContainText("This is the still design");
});

test("a link carries the design past the server, and old links still open", async ({ page, context }) => {
  await open(page, "/lab/?preset=Peach%20Fizz");
  await expect.poll(() => paintOf(light(page))).toContain("rgb(255, 236, 210)");
  await page.getByRole("button", { name: "Link", exact: true }).click();
  // It asks for this design of the app, because the classic one does not know such links.
  await expect.poll(() => clipboard(page)).toContain("/lab/?look=new#d=");
  const link = await clipboard(page);
  /** Leaves another design in this browser, so that only the link can bring the first one back. */
  const keepAnother = async () => {
    const tab = await context.newPage();
    await open(tab, "/lab/?preset=Dusk");
    await expect.poll(() => paintOf(light(tab))).not.toContain("rgb(255, 236, 210)");
    await tab.waitForTimeout(1200);
    await tab.goto("/lab/");
    await settle(tab);
    expect(await paintOf(light(tab))).not.toContain("rgb(255, 236, 210)");
    await tab.close();
  };

  await keepAnother();
  const other = await context.newPage();
  const asked: string[] = [];
  other.on("request", (request) => asked.push(request.url()));
  await other.goto(new URL(link).pathname + new URL(link).search + new URL(link).hash);
  await settle(other);
  await expect.poll(() => paintOf(light(other))).toContain("rgb(255, 236, 210)");
  expect(asked.filter((address) => address.includes("d="))).toEqual([]);
  await expect(other).toHaveURL(/\/lab\/$/);

  await other.close();
  await keepAnother();
  const old = await context.newPage();
  await old.goto(`/lab/?d=${link.split("#d=")[1]}`);
  await settle(old);
  await expect.poll(() => paintOf(light(old))).toContain("rgb(255, 236, 210)");
  await old.goto("/lab/#d=broken");
  await expect(old.locator(".k-toasts")).toContainText("This link is damaged");
});

test("the work and the favourites of the classic design are taken over, and stay there as they are", async ({ page }) => {
  /** What the classic design writes: one gradient with this angle, and favourites with these names. */
  const work = (angle: number, ...names: string[]) =>
    page.evaluate(
      ([angle, names]) => {
        const layer = (angle: number) => ({ type: "linear", angle, stops: [{ id: "a", color: "#112233", alpha: 1, pos: 0 }, { id: "b", color: "#ddeeff", alpha: 1, pos: 100 }] });
        localStorage.setItem("gradientlab:state:v1", JSON.stringify({ tool: "gradient", gradient: { layers: [layer(angle)] } }));
        localStorage.setItem("gradientlab:favourites:v1", JSON.stringify(names.map((name, i) => ({ id: name, name, at: 1700000000000 + i, tool: "gradient", data: { layers: [layer(name.length)] } }))));
      },
      [angle, names] as const,
    );
  const classic = () => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("gradientlab:")));
  const shelf = page.locator(".shelf li");
  await page.goto("/faq/");
  await work(45, "An old one");
  const before = await classic();
  await open(page);
  await expect.poll(() => paintOf(light(page))).toContain("45deg");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(shelf).toHaveCount(1);
  await expect(shelf).toContainText("An old one");
  await page.getByRole("spinbutton", { name: "Angle", exact: true }).fill("12");
  await page.waitForTimeout(1200);
  expect(await classic()).toEqual(before);

  // Back there something else is made. Here is work of its own now, so the other one is only offered.
  await page.goto("/faq/");
  await work(222, "An old one", "A new one");
  await open(page);
  const offer = page.locator(".k-toast", { hasText: "You also changed this in the classic design." });
  await expect(offer).toBeVisible();
  await expect.poll(() => paintOf(light(page))).toContain("12deg");
  await offer.getByRole("button", { name: "Open that version" }).click();
  await expect.poll(() => paintOf(light(page))).toContain("222deg");
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect.poll(() => paintOf(light(page))).toContain("12deg");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(shelf).toHaveCount(2);

  // What is deleted here does not come back, and once taken over nothing comes twice.
  await shelf.filter({ hasText: "An old one" }).getByRole("button", { name: /Delete/ }).click();
  await expect(shelf).toHaveCount(1);
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(offer).toHaveCount(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(shelf).toHaveCount(1);
  expect(await classic()).toHaveLength(2);

  // Clearing everything means the classic design too, and can be taken back.
  const last = await classic();
  await page.goto("/privacy/");
  await settle(page);
  await expect(page.locator(".kept")).toContainText("What you made in the classic design");
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.locator(".kept")).toContainText("Right now this browser keeps nothing of yours.");
  expect(await classic()).toEqual([]);
  await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".kept")).toContainText("What you made in the classic design");
  expect(await classic()).toEqual(last);
});

test("the text check measures the headline and can make it readable", async ({ page }) => {
  await open(page, "/lab/?preset=Pie%20Chart");
  await page.locator(".group", { hasText: "Text check" }).locator("summary").click();
  await page.getByRole("switch", { name: "Lay a headline over it" }).click();
  const headline = page.locator(".headline p");
  await expect(headline).toHaveText("Can you read this?");
  await page.getByRole("radio", { name: "My own" }).check();
  await page.locator(".group", { hasText: "Text check" }).locator(".colour-text").fill("#ffffff");
  await expect(page.locator(".verdict")).toContainText("Too faint");
  await page.getByRole("button", { name: "Add a veil that makes it readable" }).click();
  await expect(page.locator(".verdict")).toContainText("Readable where it stands");
  expect(await copied(page)).toMatch(/linear-gradient\(rgba\(0, 0, 0, 0\.\d+\), rgba\(0, 0, 0, 0\.\d+\)\)/);
  await drag(page, headline, 60, 80);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Redo" })).toBeEnabled();
});

test("a text colour that lets the light through is measured as it is seen", async ({ page }) => {
  const stops = [0, 100].map((pos) => ({ id: `s${pos}`, color: "#5b2bff", alpha: 1, pos }));
  await open(page, addressOf("gradient", { layers: [{ id: "one", type: "linear", angle: 90, stops }] }));
  const group = page.locator(".group", { hasText: "Text check" });
  await group.locator("summary").click();
  await page.getByRole("switch", { name: "Lay a headline over it" }).click();
  await page.getByRole("radio", { name: "My own" }).check();
  const colour = group.locator(".colour-text").first();
  // Worked out by hand: 6.49 for white, and 3.21 for #bdaaff, which is white at 60 % on #5b2bff.
  await colour.fill("#ffffff");
  await expect(page.locator(".verdict")).toContainText("6.4:1");
  await colour.fill("rgb(255 255 255 / 60%)");
  await colour.blur();
  await expect(page.locator(".verdict")).toContainText("3.2:1");
  await expect(page.locator(".headline")).toHaveCSS("color", "rgba(255, 255, 255, 0.6)");
  await expect(group.getByRole("slider", { name: "Opacity" })).toHaveValue("60");
  await shoot(page, "lab-check-opacity");
  await group.getByRole("slider", { name: "Opacity" }).fill("100");
  await expect(page.locator(".verdict")).toContainText("6.4:1");
});

for (const size of ["desktop", "phone"] as const) {
  test(`the controls go, and the way back is written on it, on a ${size}`, async ({ page }) => {
    await page.setViewportSize(sizes[size]);
    await open(page);
    const panel = page.locator(".panel");
    const back = page.getByRole("button", { name: "Show the controls" });
    await page.getByRole("button", { name: "Hide the controls" }).click();
    await expect(panel).toBeHidden();
    await expect(back).toHaveText("Show the controls");
    await expect(back).toBeInViewport({ ratio: 1 });
    expect(await overflow(page)).toEqual([]);
    await shoot(page, `lab-folded-${size}`);
    await back.click();
    await expect(panel).toBeVisible();
    // The same by the keyboard, where it can happen by accident.
    await page.keyboard.press("h");
    await expect(panel).toBeHidden();
    await expect(back).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("h");
    await expect(panel).toBeVisible();
    if (size === "phone") {
      await inLanguage(page, "/lab/", "de");
      await page.locator(".fold").click();
      await expect(page.locator(".fold span")).toBeVisible();
      expect([...(await overflow(page)), ...(await brokenWords(page, ".fold"))]).toEqual([]);
      await shoot(page, "lab-folded-de-phone");
    }
  });
}

test("on a phone the design stays in sight while a value is changed", async ({ page }) => {
  await page.setViewportSize(sizes.phone);
  await open(page);
  const found: string[] = [];
  for (const [name, setting] of [["Grain", "Amount"], ["Text check", "Veil"], ["Motion", "Seconds"]] as const) {
    const group = page.locator(".group", { has: page.locator("summary", { hasText: name }) });
    await group.locator("summary").click();
    if (name === "Text check") await page.getByRole("switch", { name: "Lay a headline over it" }).click();
    if (name === "Motion") await page.getByRole("switch", { name: "Move between two states" }).click();
    const field = group.getByRole("slider", { name: setting, exact: true });
    await field.scrollIntoViewIfNeeded();
    await field.focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
    const [stage, value] = [await page.locator(".stage").boundingBox(), await field.boundingBox()];
    if (!stage || !value) throw new Error("Nothing to see");
    // The upper third of the screen at least shows the light, and the value is not behind it.
    if (stage.y < -1 || stage.y + stage.height < sizes.phone.height / 3) found.push(`${setting}: the stage reaches from ${stage.y} to ${stage.y + stage.height}`);
    if (value.y < stage.y + stage.height) found.push(`${setting} lies under the stage`);
    await shoot(page, `lab-change-${setting.toLowerCase()}-phone`);
  }
  expect(found).toEqual([]);
});

test("the words on the glass can be read on every backdrop", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await open(page, "/lab/?tool=glass");
  const card = page.locator(".glass-card");
  // White has 2.8:1 and 3:1 on the first two, 1.1:1 on the shapes, which are nearly white, and on the grid more than the dark colour.
  for (const [backdrop, colour] of [["Aurora", "rgb(255, 255, 255)"], ["Sunset", "rgb(255, 255, 255)"], ["Shapes", "rgb(15, 23, 42)"], ["Grid", "rgb(255, 255, 255)"]]) {
    await page.getByRole("button", { name: backdrop, exact: true }).click();
    await expect(card).toHaveCSS("color", colour);
    if (backdrop === "Shapes") await shoot(page, "lab-glass-shapes");
  }
});

test("every other tool writes what it shows", async ({ page }) => {
  await open(page);
  await tool(page, "Box shadow");
  await page.locator(".bar").getByRole("spinbutton", { name: "Elevation" }).fill("60");
  const shadow = await copied(page);
  expect(shadow).toMatch(/^\.shadow \{\n {2}box-shadow:/);
  expect(await page.locator(".shadow-box").evaluate((box) => getComputedStyle(box).boxShadow)).toContain("60px");
  expect(shadow).toContain("60px");
  await paintsTheSame(page, ["box-shadow", "border-top-left-radius"]);

  await tool(page, "Text");
  await page.getByRole("textbox", { name: "Sample text" }).fill("Hello");
  await expect(page.locator(".text-sample")).toHaveText("Hello");
  await page.getByRole("button", { name: "Neon" }).click();
  expect(await copied(page)).toContain("text-shadow:");
  const type = ["font-family", "font-size", "font-weight", "line-height", "letter-spacing"];
  await paintsTheSame(page, ["color", "text-shadow", ...type]);
  await page.getByRole("radio", { name: "Gradient", exact: true }).last().check();
  await paintsTheSame(page, ["background-image", "background-clip", "color", "filter", "padding-top", "padding-left", ...type]);

  await tool(page, "Glass");
  await page.locator(".bar").getByRole("spinbutton", { name: "Backdrop blur" }).fill("30");
  expect(await copied(page)).toContain("backdrop-filter: blur(30px)");
  expect(await page.locator(".glass-card").evaluate((card) => getComputedStyle(card).backdropFilter)).toContain("blur(30px)");
  await paintsTheSame(page, ["background-color", "background-image", "backdrop-filter", "border-top-width", "border-top-color", "border-top-left-radius", "box-shadow"]);

  await tool(page, "Shape");
  await drag(page, page.getByRole("slider", { name: "Top edge handle" }).first(), 40, 0);
  expect(await copied(page)).toMatch(/border-radius: \d+% \d+% \d+% \d+% \/ /);
  await paintsTheSame(page, ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"]);
  await page.getByRole("radio", { name: "Clip-path" }).check();
  await page.getByRole("button", { name: "Star" }).click();
  await expect(page.locator(".shape-box .lamp")).toHaveCount(10);
  expect(await copied(page)).toContain("clip-path: polygon(50% 0%, 61% 35%");
  await paintsTheSame(page, ["clip-path"]);

  await tool(page, "Gradient");
  await page.getByRole("button", { name: "Random", exact: true }).click();
  await paintsTheSame(page, ["background-image"]);
  await tool(page, "Mesh");
  await page.getByRole("button", { name: "Random", exact: true }).click();
  await paintsTheSame(page, ["background-image", "background-color"]);
});

test("the light of the home page moves with the arrow keys, and goes to the lab", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const code = page.locator(".hero .code");
  const placeIn = async () => /at ([\d.]+)% ([\d.]+)%/.exec(await code.innerText())?.slice(1) ?? [];
  const before = await placeIn();
  await page.locator(".hero .lamp").first().focus();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("ArrowUp");
  const place = await placeIn();
  expect([Number(place[0]) - Number(before[0]), Number(place[1]) - Number(before[1])].map(Math.round)).toEqual([10, -1]);
  await page.getByRole("link", { name: "Open this in the lab" }).click();
  await expect(page).toHaveURL(/\/lab\/$/);
  await expect.poll(() => paintOf(light(page))).toContain(`${place[0]}% ${place[1]}%`);
});

test("a tab that was only left open does not take the work of another one back", async ({ page, context }) => {
  const angleOf = (tab: Page) => tab.getByRole("spinbutton", { name: "Angle", exact: true });
  await open(page);
  await angleOf(page).fill("20");
  await page.waitForTimeout(1200);
  const second = await context.newPage();
  await open(second);
  await expect(angleOf(second)).toHaveValue("20");
  await angleOf(second).fill("77");
  await second.waitForTimeout(1200);
  await second.close();
  // The first tab goes last, and has nothing new to say.
  await page.goto("about:blank");
  await open(page);
  await expect(angleOf(page)).toHaveValue("77");
});

test("a double click does things once, where two presses do them twice", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const name = page.getByRole("textbox", { name: "Name for this design" });
  const save = page.locator(".plate").getByRole("button", { name: "Save", exact: true });
  const shelf = page.locator(".shelf li");
  for (const [i, next] of ["First", "Second", "Third", "Fourth"].entries()) {
    await name.fill(next);
    await pressTwice(page, save);
    await expect(page.getByText(`This is “${next}”, as it was saved.`)).toHaveCount(1);
    await expect(shelf).toHaveCount(i + 1);
  }
  // The same design a second time is of no use to anyone, and pressing Save once more says so.
  await save.click({ force: true });
  await expect(page.locator(".k-toasts")).toContainText("This is “Fourth”, as it was saved.");
  await expect(shelf).toHaveText([/Fourth/, /Third/, /Second/, /First/]);
  // When a design goes, the next one moves up below the pointer. A double click leaves it alone.
  await pressTwice(page, page.getByRole("button", { name: "Delete Third" }));
  await expect(shelf).toHaveText([/Fourth/, /Second/, /First/]);
  await pressTwice(page, page.getByRole("button", { name: "Delete Second" }), "separate");
  await expect(shelf).toHaveText([/Fourth/]);

  let downloads = 0;
  page.on("download", () => downloads++);
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Width in pixels" }).fill("64");
  await page.getByRole("spinbutton", { name: "Height in pixels" }).fill("64");
  const png = page.getByRole("button", { name: "Download PNG" });
  // The first one starts the worker, and the next ones are quick.
  await png.click();
  await expect.poll(() => downloads).toBe(1);
  await pressTwice(page, png, "separate");
  await expect.poll(() => downloads).toBe(3);
  await pressTwice(page, png);
  await page.waitForTimeout(800);
  expect(downloads).toBe(4);
});

test("what is pressed stays below the pointer, and no message lies over a plate", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize(sizes.desktop);
  await open(page);
  const plate = page.locator(".plate");
  const shelf = page.locator(".shelf li");
  const message = page.locator(".k-toast").first();
  const found: string[] = [];
  /** Notes when a part of the plate moves or goes while something happens. */
  const still = async (what: string, part: Locator, work: () => Promise<unknown>) => {
    const before = await part.boundingBox();
    await work();
    await page.waitForTimeout(300);
    const after = (await part.count()) ? await part.boundingBox() : null;
    if (!before || !after) found.push(`${what}: gone`);
    else if (Math.hypot(after.x - before.x, after.y - before.y) > 0.5) found.push(`${what}: moves by ${Math.round(after.y - before.y)} px`);
  };
  /** Notes when the message lies over something. */
  const clearOf = async (what: string, part: Locator) => {
    // Below the pointer it stays for as long as this looks at it.
    await message.hover();
    const [a, b] = [await message.boundingBox(), await part.boundingBox()];
    if (!a || !b || (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y)) found.push(`the message lies over ${what}`);
  };

  await page.getByRole("button", { name: "Code", exact: true }).click();
  const formats = plate.getByRole("radiogroup", { name: "Code format" });
  for (const format of ["Variables", "SVG", "Tailwind", "CSS"]) await still(`formats, ${format}`, formats, () => plate.getByRole("radio", { name: format, exact: true }).check());

  await page.getByRole("button", { name: "Save", exact: true }).click();
  const name = plate.getByRole("textbox", { name: "Name for this design" });
  const save = plate.getByRole("button", { name: "Save", exact: true });
  for (const next of ["Harbour", "Harvest", "Meadow", "Moor", "Mist"]) {
    await name.fill(next);
    await still(`Save, ${next}`, save, () => save.click());
  }
  await expect(shelf).toHaveCount(5);
  await clearOf("the plate", plate);
  await shoot(page, "lab-kept-desktop");
  // In a narrow window the line with the stops has more rows.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(300);
  await clearOf("the bar", page.locator(".bar"));
  await page.setViewportSize(sizes.desktop);

  const search = plate.getByRole("searchbox", { name: "Search designs" });
  await still("search, typing", search, () => search.pressSequentially("har"));
  await expect(shelf).toHaveCount(2);
  // With four left the field is still there, and so is what was typed.
  await still("search, the fifth design goes", search, () => page.getByRole("button", { name: "Delete Harvest" }).click());
  await expect(shelf).toHaveText([/Harbour/]);

  await page.getByRole("button", { name: "Image", exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Width in pixels" });
  await page.getByRole("spinbutton", { name: "Height in pixels" }).fill("5000");
  await still("width", width, () => width.fill("5000"));
  await expect(plate).toContainText("25 million pixels are too many for some phones.");

  // In a tall window, because in a low one this plate has no room left to grow.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole("button", { name: "Paste CSS", exact: true }).click();
  const css = page.getByRole("textbox", { name: "CSS to parse" });
  const read = plate.getByRole("button", { name: "Edit this CSS" });
  await css.fill("nothing");
  await still("CSS, a remark comes", css, () => read.click());
  await expect(plate.locator(".problem")).toBeVisible();
  // Typing takes the remark away, but not its room.
  await still("Edit this CSS, typing goes on", read, () => css.press("a"));
  await expect(plate.locator(".problem")).toBeHidden();
  expect(found).toEqual([]);
});

test("two hundred designs with long names come in, and go again when that was a mistake", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize(sizes.phone);
  await open(page);
  const designs = Array.from({ length: 200 }, (_, i) => ({ tool: TOOLS[i % 6] === "Box shadow" ? "shadow" : TOOLS[i % 6].toLowerCase(), data: {}, id: `d${i}`, name: `${"Abendlicht ".repeat(5)}${i}`, at: 1_700_000_000_000 + i * 86_400_000 }));
  await page.locator('input[type="file"]').setInputFiles({ name: "many.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "gradientlab", designs })) });
  await expect(page.locator(".k-toasts")).toContainText("200 designs imported");
  await expect(page.locator(".shelf li")).toHaveCount(200);
  expect(await overflow(page)).toEqual([]);
  await shoot(page, "lab-many-phone");
  await page.locator(".k-toast", { hasText: "imported" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".shelf li")).toHaveCount(0);
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});

test("fields take what is typed key by key, and a stopped button says why", async ({ page }) => {
  await open(page);
  const colour = page.locator(".ruler .colour-text");
  await colour.click();
  await colour.press("Control+a");
  await colour.pressSequentially("#ff8800");
  await colour.press("Enter");
  const position = page.getByRole("spinbutton", { name: "Position" });
  await position.click();
  await position.press("Control+a");
  await position.pressSequentially("12,5");
  await position.press("Tab");
  expect(await copied(page)).toContain("#ff8800 12.5%");
  // Out of range while typing, it only counts once it can.
  const angle = page.getByRole("spinbutton", { name: "Angle", exact: true });
  await angle.click();
  await angle.press("Control+a");
  await angle.pressSequentially("999");
  await angle.press("Tab");
  await expect(angle).toHaveValue("360");

  const remove = page.getByRole("button", { name: "Remove stop" });
  await remove.click();
  await remove.click({ force: true });
  await expect(page.locator(".k-toasts")).toContainText("A gradient needs at least two stops.");
  await expect(page.locator(".ruler .stop")).toHaveCount(2);

  // A mark for the thousands is no decimal point.
  await page.getByRole("button", { name: "Image", exact: true }).click();
  const width = page.getByRole("spinbutton", { name: "Width in pixels" });
  await width.click();
  await width.press("Control+a");
  await width.pressSequentially("2,560");
  await width.press("Tab");
  await expect(width).toHaveValue("2560");
});

/** Words that a line break cuts in two. Chinese, Japanese and Korean may break anywhere. */
const brokenWords = (page: Page, where: string) =>
  page.evaluate((selector) => {
    const broken: string[] = [];
    for (const part of document.querySelectorAll(selector)) {
      const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (node.parentElement?.closest(".sr, script, style")) continue;
        for (const match of node.data.matchAll(/[^\s\u2e80-\u9fff\uac00-\ud7af]{2,}/g)) {
          const range = document.createRange();
          const from = match.index ?? 0;
          range.setStart(node, from);
          range.setEnd(node, from + match[0].length);
          if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top / 4))).size > 1) broken.push(`“${match[0]}” is broken`);
        }
      }
    }
    return broken;
  }, where);

/** What cannot be taken because something else lies over its middle. */
const covered = (page: Page, what: string) =>
  page.evaluate((selector) => {
    return [...document.querySelectorAll(selector)].flatMap((part) => {
      const box = part.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return [];
      const top = document.elementFromPoint(x, y);
      return top && part.contains(top) ? [] : [`“${part.getAttribute("aria-label")}” lies under ${top?.className || top?.tagName}`];
    });
  }, what);

const inLanguage = async (page: Page, address: string, lang: string) => {
  await page.goto(`${address}${address.includes("?") ? "&" : "?"}lang=${lang}`);
  await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
  await settle(page);
};

test("a phone 320 pixels wide holds the longest languages", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const found: string[] = [];
  for (const lang of ["de", "uk", "ar"]) {
    for (const [name, address] of [["home", "/"], ["gradient", "/lab/?tool=gradient"], ["text", "/lab/?tool=text"], ["shape", "/lab/?tool=shape"], ["shadow", "/lab/?tool=shadow"]] as const) {
      await inLanguage(page, address, lang);
      const problems = [...(await overflow(page)), ...(await brokenWords(page, ".text-sample, .tools, .corner"))];
      if (name === "home") problems.push(...(await lampsOnWords(page)));
      found.push(...problems.map((problem) => `${lang} ${name}: ${problem}`));
      await shoot(page, `narrow-${lang}-${name}`);
    }
  }
  expect(found).toEqual([]);
});

/** The lamps of the home page that stand on its words or on the plate with the code, and words that lie under that plate. */
const lampsOnWords = (page: Page) =>
  page.evaluate(() => {
    const words = [...document.querySelectorAll(".hero h1 span, .hero-words p, .hero-plate")].map((part) => {
      if (part.matches(".hero-plate")) return part.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(part);
      return range.getBoundingClientRect();
    });
    const meet = (a: DOMRect, b: DOMRect) => b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const plate = words.pop();
    const under = words.flatMap((line, i) => (plate && meet(plate, line) ? [`text ${i + 1} lies under the plate`] : []));
    if (plate) words.push(plate);
    return [...document.querySelectorAll(".hero .lamp")].flatMap((lamp, i) => (words.some((line) => meet(lamp.getBoundingClientRect(), line)) ? [`lamp ${i + 1} stands on something`] : [])).concat(under);
  });

test("the checks for words and handles notice a fault that is put in", async ({ page }) => {
  await open(page, "/");
  expect(await lampsOnWords(page)).toEqual([]);
  const plate = await page.addStyleTag({ content: ".hero-plate { translate: 0 -240px }" });
  expect(await lampsOnWords(page)).toContain("text 2 lies under the plate");
  await plate.evaluate((style) => style.parentNode?.removeChild(style));
  await page.addStyleTag({ content: ".hero .lamp { left: 20% !important; top: 25% !important }" });
  expect(await lampsOnWords(page)).toContain("lamp 1 stands on something");

  await open(page, "/lab/?tool=mesh");
  expect([...(await covered(page, ".stage .lamp")), ...(await brokenWords(page, ".tools, .corner"))]).toEqual([]);
  await page.addStyleTag({ content: ".stage::after { content: ''; position: absolute; inset: 0; z-index: 99 } .tools .door { width: 30px; flex: none; overflow-wrap: anywhere !important }" });
  expect((await covered(page, ".stage .lamp")).length).toBeGreaterThan(3);
  expect(await brokenWords(page, ".tools, .corner")).toContain("“Presets” is broken");
});

test("in no language stands a lamp on a word, or breaks the name of a tool", async ({ page }) => {
  test.setTimeout(240_000);
  const languages = readdirSync("public/locales").flatMap((file) => (/^[a-z]{2}\.json$/.test(file) ? [file.slice(0, 2)] : []));
  expect(languages.length).toBeGreaterThan(15);
  const found: string[] = [];
  for (const lang of ["en", ...languages]) {
    await page.setViewportSize({ width: 360, height: 740 });
    await inLanguage(page, "/", lang);
    for (const [width, height] of [[360, 740], [768, 1024], [1024, 700], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      found.push(...[...(await lampsOnWords(page)), ...(await overflow(page))].map((problem) => `${lang} home ${width}: ${problem}`));
    }
    await page.setViewportSize({ width: 360, height: 740 });
    await inLanguage(page, "/lab/", lang);
    found.push(...[...(await brokenWords(page, ".tools, .corner")), ...(await overflow(page))].map((problem) => `${lang} lab: ${problem}`));
  }
  expect(found).toEqual([]);
});

/** Lamps that lie over a word, the plate with the code or the frame, where they should pass behind them. */
const lampsBefore = (page: Page) =>
  page.evaluate(() => {
    const solid = [...document.querySelectorAll<HTMLElement>(".hero h1 span, .hero-words p, .hero-plate, .top-tab")].map((part) => {
      // A finger goes through the words while the lamps move, and so would this question.
      part.style.pointerEvents = "auto";
      const range = document.createRange();
      range.selectNodeContents(part);
      return { name: part.className || part.textContent, box: (part.matches(".hero-plate, .top-tab") ? part : range).getBoundingClientRect() };
    });
    return [...document.querySelectorAll(".hero .lamp")].flatMap((lamp, i) => {
      const a = lamp.getBoundingClientRect();
      return solid.flatMap(({ name, box: b }) => {
        const [left, right, top, bottom] = [Math.max(a.left, b.left), Math.min(a.right, b.right), Math.max(a.top, b.top), Math.min(a.bottom, b.bottom)];
        return left < right && top < bottom && lamp.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)) ? [`lamp ${i + 1} lies over “${name}”`] : [];
      });
    });
  });

const letMove = async (page: Page) => {
  await page.locator('.hero-plate input[value="moving"]').check({ force: true });
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
};
/** Stops everything that moves at one moment, from 0 to 1. */
const goTo = (page: Page, share: number) =>
  page.evaluate((share) => {
    for (const one of document.getAnimations()) {
      one.pause();
      one.currentTime = Number(one.effect?.getComputedTiming().duration) * share;
    }
  }, share);

test("a lamp that is taken while the light moves stays below the pointer, and so do the others", async ({ page }) => {
  await open(page, "/");
  await letMove(page);
  await goTo(page, 0.5);
  const middles = () => page.locator(".hero .lamp").evaluateAll((lamps) => lamps.map((lamp) => lamp.getBoundingClientRect()).map(({ left, top, width, height }) => [left + width / 2, top + height / 2]));
  const before = await middles();
  // One that lies free, so that a hand can take it.
  const free = await page.locator(".hero .lamp").evaluateAll((lamps) => lamps.findIndex((lamp) => { const { left, top, width, height } = lamp.getBoundingClientRect(); return lamp.contains(document.elementFromPoint(left + width / 2, top + height / 2)); }));
  expect(free).toBeGreaterThan(-1);
  const [x, y] = before[free];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 12, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.hero-plate input[value="still"]')).toBeChecked();
  const after = await middles();
  for (const [i, [left, top]] of after.entries()) {
    expect(Math.abs(left - before[i][0] - (i === free ? 30 : 0)), `lamp ${i + 1} from the left`).toBeLessThan(2.5);
    expect(Math.abs(top - before[i][1] - (i === free ? 12 : 0)), `lamp ${i + 1} from above`).toBeLessThan(2.5);
  }

  // An arrow key takes a step from where the lamp is, and not from where it set out.
  await letMove(page);
  await goTo(page, 0.5);
  const under = await middles();
  await page.locator(".hero .lamp").nth(2).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('.hero-plate input[value="still"]')).toBeChecked();
  const step = (await page.locator(".hero").evaluate((hero) => hero.getBoundingClientRect().height)) / 100;
  for (const [i, [left, top]] of (await middles()).entries()) {
    expect(Math.abs(left - under[i][0]), `lamp ${i + 1} from the left, by key`).toBeLessThan(2.5);
    expect(Math.abs(top - under[i][1] - (i === 2 ? step : 0)), `lamp ${i + 1} from above, by key`).toBeLessThan(2.5);
  }
});

test("lamps that move on their own cover no word, no code and no button", async ({ page }) => {
  test.setTimeout(120_000);
  const moments = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.999];
  const found: string[] = [];
  for (const [name, width, height, lang] of [["phone", 390, 844, "en"], ["small phone", 320, 640, "de"], ["phone in Arabic", 360, 740, "ar"], ["tablet", 820, 1180, "en"], ["laptop", 1280, 720, "ar"], ["screen", 1440, 900, "en"]] as const) {
    await page.setViewportSize({ width, height });
    await inLanguage(page, "/", lang);
    await letMove(page);
    for (const share of moments) {
      await goTo(page, share);
      // Where the lamps have a band of their own they do not even pass behind the words.
      found.push(...[...(width <= 860 ? await lampsOnWords(page) : []), ...(await lampsBefore(page))].map((problem) => `${name} at ${share}: ${problem}`));
      if (share === 0.5 || share === 0.999) await shoot(page, `home-moves-${name.replaceAll(" ", "-")}-${share === 0.5 ? "midway" : "end"}`);
    }
  }
  expect(found).toEqual([]);

  await page.addStyleTag({ content: ".hero .lamp { z-index: 3 !important } .hero .hero-words { z-index: auto !important }" });
  for (const share of moments) {
    await goTo(page, share);
    found.push(...(await lampsBefore(page)));
  }
  expect(found.length, "a fault that is put in").toBeGreaterThan(0);
});

for (const [name, width, height] of [["small-laptop", 1024, 768], ["laptop", 1280, 720], ["screen", 1920, 1080], ["small-phone", 360, 640], ["phone-sideways", 844, 390]] as const) {
  test(`the light and the lab on a ${name}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    const found: string[] = [];
    for (const [part, address] of [["home", "/"], ["gradient", "/lab/"], ["mesh", "/lab/?tool=mesh"], ["shadow", "/lab/?tool=shadow"]] as const) {
      await page.goto(address);
      await settle(page);
      if (part === "home") found.push(...(await lampsOnWords(page)));
      found.push(...(await overflow(page)).map((problem) => `${part}: ${problem}`));
      await shoot(page, `${name}-${part}`);
    }
    // The way out is in sight without scrolling.
    if (height > 520) await expect(page.getByRole("button", { name: "Copy CSS" })).toBeInViewport({ ratio: 1 });
    expect(found).toEqual([]);
  });
}

// German has the longest words, and Arabic turns everything around.
for (const lang of ["de", "ar"] as const) {
  test(`the light and the lab in ${lang}`, async ({ page }) => {
    test.setTimeout(90_000);
    const found: string[] = [];
    for (const size of ["desktop", "phone"] as const) {
      await page.setViewportSize(sizes[size]);
      for (const [name, address] of [["home", "/"], ["gradient", "/lab/?tool=gradient"], ["mesh", "/lab/?tool=mesh"], ["shape", "/lab/?tool=shape"]] as const) {
        await inLanguage(page, address, lang);
        found.push(...(await covered(page, ".stage .lamp, .hero .lamp")).map((problem) => `${size} ${name}: ${problem}`));
        if (name === "home") found.push(...(await lampsOnWords(page)).map((problem) => `${size} home: ${problem}`));
        found.push(...(await overflow(page)).map((problem) => `${size} ${name}: ${problem}`));
        await shoot(page, `${lang}-${name}-${size}`);
      }
    }
    expect(found).toEqual([]);
  });
}

test("saved work can be cleared, and comes back when that was a mistake", async ({ page, context }) => {
  const angle = (tab: Page) => tab.getByRole("spinbutton", { name: "Angle", exact: true });
  await open(page);
  await page.keyboard.press("Control+s");
  await page.getByRole("textbox", { name: "Name for this design" }).fill("Kept");
  await page.keyboard.press("Enter");
  await expect(page.locator(".shelf").getByText("Kept")).toBeVisible();
  // The page closes right after this change, so it is not in the database yet.
  await angle(page).fill("78");
  await page.goto("/privacy/");
  await settle(page);
  const kept = page.locator(".kept");
  await expect(kept).toContainText("The design you are working on");
  await expect(kept).toContainText("1 saved design");
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(kept).toContainText("Right now this browser keeps nothing of yours.");
  const other = await context.newPage();
  await open(other);
  await expect(angle(other)).toHaveValue("135");
  await other.close();

  await page.locator(".k-toast").getByRole("button", { name: "Undo" }).click();
  await expect(kept).toContainText("The design you are working on");
  await expect(kept).toContainText("1 saved design");
  await open(page);
  await expect(angle(page)).toHaveValue("78");
  await page.keyboard.press("Control+s");
  await expect(page.locator(".shelf").getByText("Kept")).toBeVisible();
});

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.map((found) => `${found.id}: ${found.nodes.slice(0, 5).map((node) => `${node.target.join(" ")} ${node.any[0]?.message ?? node.all[0]?.message ?? ""}`).join(" | ")}`);
};

for (const size of ["desktop", "phone"] as const) {
  test(`every tool and every plate on a ${size}`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize(sizes[size]);
    await page.emulateMedia({ colorScheme: size === "phone" ? "dark" : "light", reducedMotion: "reduce" });
    await open(page);
    const found: string[] = [];
    const look = async (name: string) => {
      await page.waitForTimeout(150);
      if (size === "phone") {
        // Two parts stay in place while the rest goes past them, so at every moment something is half below their
        // edge. How large everything is can only be judged with both of them in line.
        await page.evaluate(() => window.scrollTo(0, 0));
        const inLine = await page.addStyleTag({ content: ".lab .stage, .lab .corner { position: relative !important; top: auto !important; bottom: auto !important; }" });
        found.push(...(await accessible(page)).map((problem) => `${name}: ${problem}`));
        await inLine.evaluate((style) => (style as Element).remove());
      } else found.push(...(await accessible(page)).map((problem) => `${name}: ${problem}`));
      found.push(...(await overflow(page)).map((problem) => `${name}: ${problem}`), ...(await overflow(page)).map((problem) => `${name}: ${problem}`));
      await shoot(page, `lab-${name}-${size}`);
      if (size === "phone") await shoot(page, `lab-${name}-${size}-whole`, true);
    };
    for (const name of TOOLS) {
      await tool(page, name);
      await look(name.toLowerCase().replace(" ", "-"));
    }
    await page.getByRole("radio", { name: "Clip-path" }).check();
    await look("polygon");
    await tool(page, "Gradient");
    for (const [button, name] of [["Presets", "presets"], ["Paste CSS", "paste"], ["Code", "code"], ["Image", "image"], ["Save", "saved"]] as const) {
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: button, exact: true }).click();
      await look(name);
    }
    await page.keyboard.press("Escape");
    await page.locator('input[type="file"]').setInputFiles(redToBlue);
    await expect(page.getByRole("button", { name: /Use the gradient/ })).toBeVisible();
    await look("picture");
    await page.keyboard.press("Escape");
    await page.locator(".group", { hasText: "Motion" }).locator("summary").click();
    await page.getByRole("switch", { name: "Move between two states" }).click();
    await page.locator(".group", { hasText: "Text check" }).locator("summary").click();
    await page.getByRole("switch", { name: "Lay a headline over it" }).click();
    await look("motion");
    expect(found).toEqual([]);
  });
}
