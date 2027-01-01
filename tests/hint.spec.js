import { expect, test } from "@playwright/test";
import { expectLargestFit, layout, messageParameter, messageText, open } from "./helpers.js";

// The same as HINT_DURATION in docs/app.js.
const HINT_DURATION = 2000;
const LANGUAGES = [
  "en", "ja", "zh-Hans", "es", "ar", "id", "pt-BR", "fr", "ru", "de",
  "vi", "tr", "fa", "th", "it", "ko", "pl", "zh-Hant", "he",
];

// Puts the test in control of time, so that the hint changes only when the test says so.
test.beforeEach(async ({ page }) => {
  await page.clock.install();
});

test("the hint takes turns in 19 languages and starts over", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  const texts = new Set();
  for (const language of LANGUAGES) {
    await expect(hint).toHaveAttribute("lang", language);
    await expect(hint).toHaveCSS("direction", ["ar", "fa", "he"].includes(language) ? "rtl" : "ltr");
    await expectLargestFit(page, "#hint");
    texts.add(await hint.textContent());
    await page.clock.runFor(HINT_DURATION);
  }
  expect(texts.size).toBe(LANGUAGES.length);

  await expect(hint).toHaveAttribute("lang", "en");
  expect(await messageText(page)).toBe("");
  expect(messageParameter(page)).toBeNull();
});

test("the hint stands still while editing and goes on afterwards", async ({ page }) => {
  await open(page);
  await page.clock.runFor(HINT_DURATION);
  const hint = page.locator("#hint");
  await expect(hint).toHaveAttribute("lang", "ja");
  const before = await layout(page, "#hint");

  await page.locator("#frame").click();
  await expect(page.locator("#message")).toBeFocused();
  await page.clock.runFor(HINT_DURATION * 3);
  await expect(hint).toHaveAttribute("lang", "ja");
  expect(await layout(page, "#hint")).toEqual(before);

  await page.keyboard.press("Escape");
  await expect(page.locator("#message")).not.toBeFocused();
  await page.clock.runFor(HINT_DURATION);
  await expect(hint).toHaveAttribute("lang", "zh-Hans");
});

test("the hint does not change the size of a message", async ({ page }) => {
  await open(page, "Hi");
  const before = await layout(page);
  await page.clock.runFor(HINT_DURATION * 3);
  expect(await layout(page)).toEqual(before);
  await expect(page.locator("#hint")).toBeHidden();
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
  expect(words).toEqual(["Hi", "Big Message", "Lucide · ISC License"]);
  // A tooltip would be in one language too.
  await expect(page.locator("body [title]")).toHaveCount(0);
});
