import { expect, test } from "@playwright/test";
import { expectLargestFit, layout, messageParameter, messageText, open } from "./helpers.js";

// One round of the hint in ms, as in docs/app.css: it appears, stays, and disappears.
const ROUND = 6000;
const LANGUAGES = [
  "en", "ja", "zh-Hans", "es", "ar", "id", "pt-BR", "fr", "ru", "de",
  "vi", "tr", "fa", "th", "it", "ko", "pl", "zh-Hant", "he",
];

// Stops the hint at the given time in ms and returns how visible it is, from 0 to 1.
function seek(page, time) {
  return page.locator("#hint").evaluate((hint, currentTime) => {
    const [animation] = hint.getAnimations();
    animation.pause();
    animation.currentTime = currentTime;
    return Number(getComputedStyle(hint).opacity);
  }, time);
}

const isRunning = (page) => page.locator("#hint").evaluate((hint) => hint.getAnimations().length > 0);

test("the hint appears slowly, stays, and disappears slowly", async ({ page }) => {
  await open(page);
  await expect(page.locator("#hint")).toHaveText("Big message");
  expect(await seek(page, 0)).toBe(0);
  for (const time of [500, 1000, ROUND - 1000, ROUND - 500]) {
    const opacity = await seek(page, time);
    expect(opacity, `at ${time} ms`).toBeGreaterThan(0.1);
    expect(opacity, `at ${time} ms`).toBeLessThan(0.9);
  }
  for (const time of [1500, 3000, 4500]) expect(await seek(page, time), `at ${time} ms`).toBe(1);
});

test("the hint goes through 19 languages, fills the screen in each, and starts over", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  const rtl = [];
  for (const [index, language] of [...LANGUAGES, "en"].entries()) {
    await seek(page, ROUND * (index + 0.5));
    await expect(hint).toHaveAttribute("lang", language);
    await expectLargestFit(page, "#hint");
    if ((await hint.evaluate((element) => getComputedStyle(element).direction)) === "rtl") rtl.push(language);
  }
  expect(rtl).toEqual(["ar", "fa", "he"]);

  expect(await messageText(page)).toBe("");
  expect(messageParameter(page)).toBeNull();
});

test("the hint stands still while editing and goes on afterwards", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  await seek(page, ROUND / 2);
  const before = await expectLargestFit(page, "#hint");

  // The caret takes its size from the phrase, so the phrase must not change now.
  await page.locator("#frame").click();
  await expect(page.locator("#message")).toBeFocused();
  await expect(hint).toBeHidden();
  expect(await isRunning(page)).toBe(false);
  expect(await layout(page, "#hint")).toEqual(before);

  await page.keyboard.press("Escape");
  await expect(page.locator("#message")).not.toBeFocused();
  await expect(hint).toBeVisible();
  await expect(hint).toHaveAttribute("lang", "en");
  await seek(page, ROUND * 1.5);
  await expect(hint).toHaveAttribute("lang", "ja");
});

test("the hint does not run behind a message", async ({ page }) => {
  await open(page, "Hi");
  await expect(page.locator("#hint")).toBeHidden();
  expect(await isRunning(page)).toBe(false);
});

test("a message is laid out in its own direction", async ({ page }) => {
  const message = page.locator("#message");
  await open(page, "Hello!");
  await expect(message).toHaveCSS("direction", "ltr");
  await open(page, "مرحبا!");
  await expect(message).toHaveCSS("direction", "rtl");
});

test("the page shows no words besides its name and its credit", async ({ page }) => {
  await open(page, "Hi");
  const words = await page.evaluate(() => document.body.innerText.split(/\s*\n\s*/).filter(Boolean));
  expect(words).toEqual(["Hi", "Big Message", "Lucide · ISC License", "Lean QR · MIT License"]);
  // A tooltip would be in one language too.
  await expect(page.locator("body [title]")).toHaveCount(0);
});
