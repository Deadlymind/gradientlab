// What the tests of the lab have in common.
import { type Locator, type Page, expect } from "@playwright/test";
import { settle } from "./site";

export const TOOLS = ["Gradient", "Mesh", "Box shadow", "Text", "Glass", "Shape"] as const;

export const open = async (page: Page, address = "/lab/") => {
  await page.goto(address);
  await settle(page);
};
export const light = (page: Page) => page.locator(".stage [data-preview]").first();
export const paintOf = (part: Locator) => part.evaluate((one) => getComputedStyle(one).backgroundImage);
export const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
export const tool = (page: Page, name: (typeof TOOLS)[number]) => page.getByRole("radio", { name, exact: true }).check();
/** The code as somebody would paste it. */
export const copied = async (page: Page, button = "Copy CSS"): Promise<string> => {
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect.poll(() => clipboard(page)).not.toBe("");
  return clipboard(page);
};
/** The address of a design, packed the way the first version of the lab did it. */
export const addressOf = (tool: string, data: unknown, mark: "#" | "?" = "#") => `/lab/${mark}d=${Buffer.from(JSON.stringify({ t: tool, s: data })).toString("base64url")}`;
