import { expect, test } from "@playwright/test";
import { messageParameter, messageText, open } from "./helpers.js";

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

// Reads the hint and how it is laid out inside the frame.
const readHint = (page) =>
  page.evaluate(() => {
    const frame = document.getElementById("frame");
    const hint = document.getElementById("hint");
    const fits = () => {
      const outer = frame.getBoundingClientRect();
      const inner = hint.getBoundingClientRect();
      return inner.width <= outer.width + 0.01 && inner.height <= outer.height + 0.01;
    };
    const style = getComputedStyle(hint);
    const size = parseFloat(style.fontSize);
    const isInside = fits();
    const current = frame.style.getPropertyValue("--size");
    frame.style.setProperty("--size", size + 1 + "px");
    const fitsWhenLarger = fits();
    frame.style.setProperty("--size", current);
    return { language: hint.lang, text: hint.textContent, direction: style.direction, size, isInside, fitsWhenLarger };
  });

test("the hint takes turns in 19 languages and starts over", async ({ page }) => {
  await open(page);
  const hints = [];
  for (const _ of LANGUAGES) {
    const hint = await readHint(page);
    expect(hint.isInside, `${hint.language} stays inside the frame`).toBe(true);
    expect(hint.fitsWhenLarger, `${hint.language} is as large as it can be`).toBe(false);
    hints.push(hint);
    await page.clock.runFor(HINT_DURATION);
  }
  expect(hints.map((hint) => hint.language)).toEqual(LANGUAGES);
  expect(new Set(hints.map((hint) => hint.text)).size).toBe(LANGUAGES.length);
  expect(hints.filter((hint) => hint.direction === "rtl").map((hint) => hint.language)).toEqual(["ar", "fa", "he"]);

  expect((await readHint(page)).language).toBe("en");
  expect(await messageText(page)).toBe("");
  expect(messageParameter(page)).toBeNull();
});

test("every browser language sees the same hint first", async ({ browser, baseURL }) => {
  for (const locale of ["ja-JP", "fr-FR"]) {
    const context = await browser.newContext({ locale, baseURL });
    const page = await context.newPage();
    await page.clock.install();
    await open(page);
    expect(new URL(page.url()).pathname).toBe("/big-message/");
    expect((await readHint(page)).language).toBe("en");
    await context.close();
  }
});

test("the hint stands still while editing and goes on afterwards", async ({ page }) => {
  await open(page);
  await page.clock.runFor(HINT_DURATION);
  const before = await readHint(page);
  expect(before.language).toBe("ja");

  await page.locator("#frame").click();
  await expect(page.locator("#message")).toBeFocused();
  await page.clock.runFor(HINT_DURATION * 3);
  expect(await readHint(page)).toEqual(before);

  await page.keyboard.press("Escape");
  await expect(page.locator("#message")).not.toBeFocused();
  await page.clock.runFor(HINT_DURATION);
  expect((await readHint(page)).language).toBe("zh-Hans");
});

test("the hint does not change the size of a message", async ({ page }) => {
  await open(page, "Hi");
  const size = () => page.locator("#message").evaluate((element) => getComputedStyle(element).fontSize);
  const before = await size();
  await page.clock.runFor(HINT_DURATION * 3);
  expect(await size()).toBe(before);
  await expect(page.locator("#hint")).toBeHidden();
});

test("a message is laid out in its own direction", async ({ page }) => {
  const direction = () => page.locator("#message").evaluate((element) => getComputedStyle(element).direction);
  await open(page, "Hello!");
  expect(await direction()).toBe("ltr");
  await open(page, "مرحبا!");
  expect(await direction()).toBe("rtl");
});

test("the page shows no words besides its name and its credit", async ({ page }) => {
  await open(page, "Hi");
  const words = await page.evaluate(() => document.body.innerText.split(/\s*\n\s*/).filter(Boolean));
  expect(words).toEqual(["Hi", "Big Message", "Lucide · ISC License"]);
  // A tooltip would be in one language too.
  await expect(page.locator("body [title]")).toHaveCount(0);
});
