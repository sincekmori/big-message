import { expect, test } from "@playwright/test";
import { blockStorage, messageParameter, open } from "./helpers.js";

const LIGHT = "rgb(255, 255, 255)";
const DARK = "rgb(11, 11, 12)";

const expectBackground = (page, color) => expect(page.locator("body")).toHaveCSS("background-color", color);
const menuButton = (page) => page.getByRole("button", { name: "Change theme" });
const menu = (page) => page.getByRole("dialog", { name: "Theme" });
const option = (page, name) => menu(page).getByRole("button", { name });

async function choose(page, name) {
  await menuButton(page).click();
  await option(page, name).click();
  await expect(menu(page)).toBeHidden();
}

// Only one theme is marked as chosen. The mark is in the page even while the menu is closed.
const expectChosen = (page, name) =>
  expect(page.locator('#themes [aria-pressed="true"]')).toHaveAttribute("aria-label", name);

test("the system theme is the default and follows the system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "Hi");
  await expectChosen(page, "System theme");
  await expectBackground(page, DARK);

  await page.emulateMedia({ colorScheme: "light" });
  await expectBackground(page, LIGHT);
});

test("the themes are out of sight until the button opens a menu right below it", async ({ page }) => {
  await open(page, "Hi");
  await expect(page.getByRole("button", { name: /theme/i })).toHaveCount(1);
  const { y } = await menuButton(page).boundingBox();
  // The menu follows the button when the page scrolls.
  // The button stays fully visible, so that the click does not scroll the page back.
  await page.evaluate(() => window.scrollTo(0, 6));
  await menuButton(page).click();
  await expect(menu(page).getByRole("button")).toHaveCount(3);
  await expect(menu(page).getByRole("button", { pressed: true })).toHaveCount(1);

  const button = await page.locator("#show-themes").boundingBox();
  const box = await menu(page).boundingBox();
  expect(button.y).toBe(y - 6);
  expect(box.y - (button.y + button.height)).toBeCloseTo(4, 0);
  expect(box.x + box.width / 2).toBeCloseTo(button.x + button.width / 2, 0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
});

test("a click anywhere else and Escape close the menu and change nothing", async ({ page }) => {
  await open(page, "Hi");
  const center = { x: page.viewportSize().width / 2, y: page.viewportSize().height / 2 };
  const button = await menuButton(page).boundingBox();
  const closings = [
    // The message is in the center, and a click on it would start editing if the menu were closed.
    () => page.mouse.click(center.x, center.y),
    () => page.mouse.click(button.x + button.width / 2, button.y + button.height / 2),
    () => page.keyboard.press("Escape"),
  ];
  for (const close of closings) {
    await menuButton(page).click();
    await expect(menu(page)).toBeVisible();
    await close();
    await expect(menu(page)).toBeHidden();
    await expect(page.locator("#message")).not.toBeFocused();
  }
  await expectChosen(page, "System theme");
});

test("the menu works with the keyboard alone", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, "Hi");
  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();
  await option(page, "Dark theme").focus();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
  await expectBackground(page, DARK);
});

for (const [name, color, system] of [
  ["Dark theme", DARK, "light"],
  ["Light theme", LIGHT, "dark"],
]) {
  test(`the ${name.toLowerCase()} works and is still chosen after a reload`, async ({ page }) => {
    // The system asks for the opposite, to show that the choice wins.
    await page.emulateMedia({ colorScheme: system });
    await open(page, "Hi");
    await choose(page, name);
    await expectChosen(page, name);
    await expectBackground(page, color);

    await page.reload();
    await expectChosen(page, name);
    await expectBackground(page, color);
  });
}

test("going back to the system theme is still chosen after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "Hi");
  await choose(page, "Light theme");
  await expectBackground(page, LIGHT);
  await choose(page, "System theme");
  await expectBackground(page, DARK);

  await page.reload();
  await expectChosen(page, "System theme");
  await expectBackground(page, DARK);
});

test("the chosen theme is applied before the page is drawn", async ({ page }) => {
  await open(page, "Hi");
  await choose(page, "Dark theme");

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
  await choose(page, "Dark theme");
  await expectBackground(page, DARK);

  // Editing works.
  await page.locator("#message").fill("Typed");
  await expect.poll(() => messageParameter(page)).toBe("Typed");

  expect(errors).toEqual([]);
});
