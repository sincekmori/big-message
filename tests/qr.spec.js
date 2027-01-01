import { expect, test } from "@playwright/test";
import { LONG_TEXT, messageUrl, open } from "./helpers.js";

const showButton = (page) => page.getByRole("button", { name: "Show QR code" });
const code = (page) => page.getByRole("img", { name: "QR code of the share URL" });

// Reads the QR code from a picture of the whole screen, like a camera. Returns null if there is none.
async function scan(page) {
  const screenshot = (await page.screenshot()).toString("base64");
  await page.addScriptTag({ path: "node_modules/jsqr/dist/jsQR.js" });
  return page.evaluate(async (source) => {
    const image = new Image();
    image.src = "data:image/png;base64," + source;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
    return window.jsQR(data, width, height)?.data ?? null;
  }, screenshot);
}

test("the button shows a QR code of the share URL", async ({ page, baseURL }) => {
  for (const text of ["Hello", "お誕生日おめでとう🎉"]) {
    await open(page, text);
    await showButton(page).click();
    await expect(code(page)).toBeVisible();
    expect(await scan(page)).toBe(messageUrl(baseURL, text));
  }
});

test("the QR code includes what was typed a moment ago", async ({ page, baseURL }) => {
  await open(page, "Old");
  await page.locator("#message").fill("Brand new");
  await showButton(page).click();
  await expect(code(page)).toBeVisible();
  expect(await scan(page)).toBe(messageUrl(baseURL, "Brand new"));
});

test("without a message, the QR code leads to the page itself", async ({ page, baseURL }) => {
  await open(page);
  await showButton(page).click();
  await expect(code(page)).toBeVisible();
  expect(await scan(page)).toBe(baseURL);
});

test("the QR code can be read on a dark page", async ({ page, baseURL }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "Hello");
  await showButton(page).click();
  await expect(code(page)).toBeVisible();
  expect(await scan(page)).toBe(messageUrl(baseURL, "Hello"));
});

test("the QR code fills the screen and never sticks out", async ({ page }) => {
  await open(page, "Hello");
  await showButton(page).click();
  await expect(code(page)).toBeVisible();
  const screen = page.viewportSize();
  expect(await page.locator("#qr").boundingBox()).toEqual({ x: 0, y: 0, ...screen });
  const box = await code(page).boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThan(Math.min(screen.width, screen.height) * 0.85);
  expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
});

test("a click anywhere, the close button, and Escape close the QR code", async ({ page }) => {
  await open(page, "Hello");
  const closings = [
    () => code(page).click(),
    () => page.getByRole("button", { name: "Close" }).click(),
    () => page.keyboard.press("Escape"),
  ];
  for (const close of closings) {
    await showButton(page).click();
    await expect(code(page)).toBeVisible();
    await close();
    await expect(code(page)).toBeHidden();
    await expect(page.locator("#message")).toBeVisible();
    await expect(page.locator("#message")).not.toBeFocused();
  }
});

test("a message that is too long for a QR code turns the button off", async ({ page }) => {
  await open(page, LONG_TEXT);
  await expect(showButton(page)).toBeDisabled();
  await page.locator("#message").fill("Short");
  await expect(showButton(page)).toBeEnabled();
  await page.locator("#message").fill(LONG_TEXT);
  await expect(showButton(page)).toBeDisabled();
});
