import { expect, test } from "@playwright/test";
import { encodeMessage, messageText, open, stubClipboard } from "./helpers.js";

const tricky = "50% off & more? #1 + 日本語 🎉\nsecond line";

test("copying right after typing includes the latest text", async ({ page, baseURL }) => {
  await stubClipboard(page);
  await open(page, "Old");
  await page.locator("#message").fill("Brand new");
  // No waiting here: the URL in the address bar has not caught up yet.
  await page.getByRole("button", { name: "Copy share URL" }).click();
  await expect.poll(() => page.evaluate(() => window.copied)).toEqual([`${baseURL}?message=${encodeMessage("Brand new")}`]);
});

test("a successful copy shows a check and tells screen readers", async ({ page }) => {
  await page.clock.install();
  await stubClipboard(page);
  await open(page, "Hi");
  const button = page.getByRole("button", { name: "Copy share URL" });
  await expect(button.locator(".icon-copy")).toBeVisible();
  await expect(button.locator(".icon-check")).toBeHidden();

  await button.click();
  await expect(button.locator(".icon-check")).toBeVisible();
  await expect(button.locator(".icon-copy")).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Share URL copied");

  // The check is temporary.
  await page.clock.runFor(2000);
  await expect(button.locator(".icon-copy")).toBeVisible();
  await expect(button.locator(".icon-check")).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("");
});

test("the share URL opens the same message", async ({ page, baseURL }) => {
  await stubClipboard(page);
  await open(page, tricky);
  await page.getByRole("button", { name: "Copy share URL" }).click();
  await expect.poll(() => page.evaluate(() => window.copied)).toEqual([`${baseURL}?message=${encodeMessage(tricky)}`]);
  const [url] = await page.evaluate(() => window.copied);

  await page.goto(url);
  expect(await messageText(page)).toBe(tricky);
});

test("a failed copy shows the URL selected, ready to copy by hand", async ({ page, baseURL }) => {
  await stubClipboard(page, { fails: true });
  await open(page, "Hi there");
  const button = page.getByRole("button", { name: "Copy share URL" });
  await button.click();

  const field = page.getByLabel("Could not copy. Copy this URL yourself.");
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(`${baseURL}?message=${encodeMessage("Hi there")}`);
  const selected = await field.evaluate((element) => element.value.slice(element.selectionStart, element.selectionEnd));
  expect(selected).toBe(`${baseURL}?message=${encodeMessage("Hi there")}`);
  await expect(button.locator(".icon-check")).toBeHidden();

  await page.keyboard.press("Escape");
  await expect(field).toBeHidden();
});

test("the URL reaches the real clipboard", async ({ page, context, browserName, baseURL }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "Clipboard");
  await page.getByRole("button", { name: "Copy share URL" }).click();
  await expect(page.getByRole("status")).toHaveText("Share URL copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}?message=${encodeMessage("Clipboard")}`);
});
