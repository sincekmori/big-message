import { expect, test } from "@playwright/test";
import { LONG_TEXT, MIN_FONT_SIZE, TALL, expectLargestFit, layout, messageText, open } from "./helpers.js";

const WIDE = { width: 844, height: 390 };

const rotateButton = (page) => page.getByRole("button", { name: "Turn the message sideways" });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(TALL);
});

test("a tall screen has a button that turns the message sideways and back", async ({ page }) => {
  await open(page, "Hello");
  const upright = await expectLargestFit(page);
  expect(upright.isSideways).toBe(false);

  await rotateButton(page).click();
  await expect(rotateButton(page)).toHaveAttribute("aria-pressed", "true");
  const sideways = await expectLargestFit(page);
  expect(sideways.isSideways).toBe(true);
  expect(sideways.lines).toBe(1);
  expect(sideways.size).toBeGreaterThan(upright.size * 1.5);

  await rotateButton(page).click();
  await expect(rotateButton(page)).toHaveAttribute("aria-pressed", "false");
  expect(await layout(page)).toEqual(upright);
});

test("the text stands upright when the screen itself is turned", async ({ page }) => {
  await open(page, "Hello");
  await rotateButton(page).click();
  await page.setViewportSize(WIDE);
  await expect(rotateButton(page)).toBeHidden();
  await expect.poll(async () => (await layout(page)).isInside).toBe(true);
  expect((await expectLargestFit(page)).isSideways).toBe(false);

  await page.setViewportSize(TALL);
  await expect(rotateButton(page)).toBeVisible();
  await expect.poll(async () => (await layout(page)).fitsWhenLarger).toBe(false);
  expect((await expectLargestFit(page)).isSideways).toBe(true);
});

test("the text stands upright while it is edited", async ({ page }) => {
  await open(page, "Hello");
  await rotateButton(page).click();
  await page.locator("#frame").click({ position: { x: 10, y: 10 } });
  await expect(page.locator("#message")).toBeFocused();
  expect((await expectLargestFit(page)).isSideways).toBe(false);

  await page.keyboard.press("Escape");
  expect((await expectLargestFit(page)).isSideways).toBe(true);
});

test("a click on sideways text starts editing without changing it", async ({ page }) => {
  await open(page, "Hello");
  await rotateButton(page).click();
  await page.locator("#message").click();
  await expect(page.locator("#message")).toBeFocused();
  await page.keyboard.type("X");
  expect((await messageText(page)).replace("X", "")).toBe("Hello");
});

test("the button ends editing", async ({ page }) => {
  await open(page, "Hello");
  await page.locator("#message").click();
  // Like a browser that keeps the focus in the message when a button is tapped.
  await rotateButton(page).evaluate((button) => button.click());
  await expect(page.locator("#message")).not.toBeFocused();
  expect((await expectLargestFit(page)).isSideways).toBe(true);
});

test("the size is right even when editing ends at once", async ({ page }) => {
  await open(page, "Hello");
  await rotateButton(page).click();
  await page.locator("#message").evaluate((message) => {
    message.focus();
    message.blur();
  });
  expect((await expectLargestFit(page)).isSideways).toBe(true);
});

test("sideways text that does not fit at the smallest size scrolls from its beginning", async ({ page }) => {
  await open(page, LONG_TEXT);
  await rotateButton(page).click();
  const result = await layout(page);
  expect(result.size).toBe(MIN_FONT_SIZE);
  expect(result.scrollsHorizontally).toBe(true);
  expect(result.scrollsVertically).toBe(false);
  expect(result.brokenWords).toEqual([]);

  const frame = await page.locator("#frame").boundingBox();
  const message = await page.locator("#message").boundingBox();
  expect(message.x + message.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
});

test("the placeholder turns too", async ({ page }) => {
  await open(page);
  await rotateButton(page).click();
  expect((await expectLargestFit(page, "#hint")).isSideways).toBe(true);
});
