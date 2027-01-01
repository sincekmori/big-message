import { expect, test } from "@playwright/test";
import { blockStorage, messageParameter, open } from "./helpers.js";

const LIGHT = "rgb(255, 255, 255)";
const DARK = "rgb(11, 11, 12)";

const background = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const scheme = (page) => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

test("the system theme is the default and follows the system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "Hi");
  await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute("aria-pressed", "true");
  expect(await scheme(page)).toBe("light dark");
  expect(await background(page)).toBe(DARK);

  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => background(page)).toBe(LIGHT);
});

for (const [name, value, color, system] of [
  ["Dark theme", "dark", DARK, "light"],
  ["Light theme", "light", LIGHT, "dark"],
]) {
  test(`the ${value} theme works and is still chosen after a reload`, async ({ page }) => {
    // The system asks for the opposite, to show that the choice wins.
    await page.emulateMedia({ colorScheme: system });
    await open(page, "Hi");
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute("aria-pressed", "false");
    expect(await scheme(page)).toBe(value);
    expect(await background(page)).toBe(color);

    await page.reload();
    await expect(page.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    expect(await scheme(page)).toBe(value);
    expect(await background(page)).toBe(color);
  });
}

test("going back to the system theme is still chosen after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "Hi");
  await page.getByRole("button", { name: "Dark theme" }).click();
  expect(await background(page)).toBe(DARK);
  await page.getByRole("button", { name: "System theme" }).click();
  expect(await background(page)).toBe(LIGHT);

  await page.reload();
  await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute("aria-pressed", "true");
  expect(await scheme(page)).toBe("light dark");
  expect(await background(page)).toBe(LIGHT);
});

test("the chosen theme is applied before the page is drawn", async ({ page }) => {
  await open(page, "Hi");
  await page.getByRole("button", { name: "Dark theme" }).click();

  // Hold back the script that runs later, so that only the script in head can have set the theme.
  await page.route("**/app.js", (route) => route.abort());
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await background(page)).toBe(DARK);
});

test("everything still works when storage is not available", async ({ page }) => {
  await blockStorage(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "Hi");

  // The theme works for as long as the page is open.
  await page.getByRole("button", { name: "Dark theme" }).click();
  expect(await background(page)).toBe(DARK);

  // Editing works.
  await page.locator("#message").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Typed");
  await expect.poll(() => messageParameter(page)).toBe("Typed");

  expect(errors).toEqual([]);
});
