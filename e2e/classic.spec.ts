// Designs that people make in one look of the lab and look for in the other. Runs with both designs behind the real web server.
import { type Page, expect, test } from "@playwright/test";
import { home, listen, open, press, shows, stored } from "./both/steps";

const angle = (page: Page) => page.getByRole("spinbutton", { name: "Angle", exact: true });
/** What the classic design keeps, letter by letter. */
const classicSaves = async (page: Page) => Object.fromEntries(Object.entries(await stored(page)).filter(([name]) => name.startsWith("local gradientlab:")));
/** A changed angle in the classic design, which it writes down a quarter of a second later. */
const turnClassic = async (page: Page, degrees: number) => {
  await angle(page).fill(String(degrees));
  await expect.poll(async () => (await classicSaves(page))["local gradientlab:state:v1"]).toContain(`"angle":${degrees}`);
};
const favourite = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Favourites" }).click();
  await page.getByRole("textbox", { name: "Name for this design" }).fill(name);
  await page.getByRole("button", { name: "Save current design" }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
};
/** The names on the shelf of the new design. */
const shelf = async (page: Page, ...names: string[]) => {
  const saved = page.locator(".shelf li");
  if (!(await page.locator(".shelf").count())) await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saved).toHaveCount(names.length);
  for (const name of names) await expect(saved.filter({ hasText: name })).toHaveCount(1);
};
const offer = (page: Page) => page.locator(".k-toast", { hasText: "You also changed this in the classic design." });

test("work and favourites from the classic design are there in the new one, and stay as they are", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/lab/", "classic");
  await turnClassic(page, 47);
  await favourite(page, "Sunrise");
  const first = await classicSaves(page);

  await press(page, "classic");
  await expect(page).toHaveURL(/\/lab\/$/);
  await expect(angle(page)).toHaveValue("47");
  await expect(offer(page)).toHaveCount(0);
  await shelf(page, "Sunrise");
  await angle(page).fill("200");
  await page.getByRole("textbox", { name: "Name for this design" }).fill("Harbour");
  await page.keyboard.press("Enter");
  await shelf(page, "Sunrise", "Harbour");
  await page.reload();
  await expect(angle(page)).toHaveValue("200");
  await shelf(page, "Sunrise", "Harbour");
  expect(await classicSaves(page)).toEqual(first);

  // Back again everything is as it was left there.
  await press(page, "new");
  await expect(angle(page)).toHaveValue("47");
  expect((await classicSaves(page))["local gradientlab:favourites:v1"]).toBe(first["local gradientlab:favourites:v1"]);
  await turnClassic(page, 130);
  await favourite(page, "Lantern");

  // Here is work of its own now, so the other one is offered, and taking it can be undone.
  await press(page, "classic");
  await expect(offer(page)).toBeVisible();
  await expect(angle(page)).toHaveValue("200");
  await offer(page).getByRole("button", { name: "Open that version" }).click();
  await expect(angle(page)).toHaveValue("130");
  await page.keyboard.press("Control+z");
  await expect(angle(page)).toHaveValue("200");
  await shelf(page, "Sunrise", "Harbour", "Lantern");
  await page.reload();
  await expect(angle(page)).toHaveValue("200");
  await expect(offer(page)).toHaveCount(0);
  await shelf(page, "Sunrise", "Harbour", "Lantern");
  expect(faults).toEqual([]);
});

test("a classic lab that was only looked at brings nothing along", async ({ page }) => {
  await open(page, "/lab/", "classic");
  // It keeps its own examples as soon as it is opened.
  await expect.poll(async () => Object.keys(await classicSaves(page))).toContain("local gradientlab:state:v1");
  await press(page, "classic");
  await expect(page.locator(".stage")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(offer(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo", exact: true }).first()).toBeDisabled();
  await page.getByRole("radio", { name: "Text", exact: true }).check();
  await expect(page.locator(".text-sample")).toHaveCSS("font-size", "120px");
});

test("a link opens in the design that made it, and an old one in both", async ({ browser }) => {
  const visitor = async () => {
    const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    return { context, page: await context.newPage() };
  };
  const link = async (page: Page, button: string) => {
    await page.getByRole("button", { name: button, exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("d=");
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const maker = await visitor();
  await open(maker.page, "/lab/", "new");
  await angle(maker.page).fill("61");
  const fresh = await link(maker.page, "Link");
  expect(fresh.startsWith(`${home}/lab/?look=new#d=`)).toBe(true);
  await open(maker.page, "/lab/", "classic");
  await angle(maker.page).fill("83");
  const old = await link(maker.page, "Copy a link to this design");
  await maker.context.close();

  const guest = await visitor();
  await guest.page.goto(fresh);
  await shows(guest.page, "new");
  await expect(angle(guest.page)).toHaveValue("61");
  await expect(guest.page).toHaveURL(/\/lab\/$/);
  await guest.context.close();

  for (const design of ["classic", "new"] as const) {
    const { context, page } = await visitor();
    if (design === "new") await open(page, "/", "new");
    await page.goto(old);
    await shows(page, design);
    await expect(angle(page)).toHaveValue("83");
    await context.close();
  }
});
