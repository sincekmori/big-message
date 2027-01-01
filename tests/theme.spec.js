import { expect, test } from "@playwright/test";
import { blockStorage, messageParameter, open } from "./helpers.js";

const LIGHT = "rgb(255, 255, 255)";
const DARK = "rgb(11, 11, 12)";

const expectBackground = (page, color) => expect(page.locator("body")).toHaveCSS("background-color", color);

test("the system theme is the default and follows the system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "Hi");
  await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute("aria-pressed", "true");
  await expectBackground(page, DARK);

  await page.emulateMedia({ colorScheme: "light" });
  await expectBackground(page, LIGHT);
});

for (const [name, color, system] of [
  ["Dark theme", DARK, "light"],
  ["Light theme", LIGHT, "dark"],
]) {
  test(`the ${name.toLowerCase()} works and is still chosen after a reload`, async ({ page }) => {
    // The system asks for the opposite, to show that the choice wins.
    await page.emulateMedia({ colorScheme: system });
    await open(page, "Hi");
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute("aria-pressed", "false");
    await expectBackground(page, color);

    await page.reload();
    await expect(page.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await expectBackground(page, color);
  });
}

test("going back to the system theme is still chosen after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "Hi");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expectBackground(page, LIGHT);
  await page.getByRole("button", { name: "System theme" }).click();
  await expectBackground(page, DARK);

  await page.reload();
  await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute("aria-pressed", "true");
  await expectBackground(page, DARK);
});

test("the chosen theme is applied before the page is drawn", async ({ page }) => {
  await open(page, "Hi");
  await page.getByRole("button", { name: "Dark theme" }).click();

  // Hold back the script that runs later, so that only the script in head can have set the theme.
  await page.route("**/app.js", (route) => route.abort());
  await page.reload();
  await expectBackground(page, DARK);
});

test("everything still works when storage is not available", async ({ page }) => {
  await blockStorage(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "Hi");

  // The theme works for as long as the page is open.
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expectBackground(page, DARK);

  // Editing works.
  await page.locator("#message").fill("Typed");
  await expect.poll(() => messageParameter(page)).toBe("Typed");

  expect(errors).toEqual([]);
});
