import { expect, test } from "@playwright/test";
import { expectLargestFit, messageParameter, messageText, open } from "./helpers.js";

const LANGUAGES = [
  "en", "ja", "zh-Hans", "es", "ar", "id", "pt-BR", "fr", "ru", "de",
  "vi", "tr", "fa", "th", "it", "ko", "pl", "zh-Hant", "he",
];

// In one round, a phrase appears, stays, and disappears.
// Stops the hint after the given number of rounds and returns how visible it is, from 0 to 1.
function seek(page, rounds) {
  return page.locator("#hint").evaluate((hint, rounds) => {
    const [animation] = hint.getAnimations();
    animation.pause();
    animation.currentTime = rounds * animation.effect.getComputedTiming().duration;
    return Number(getComputedStyle(hint).opacity);
  }, rounds);
}

test("the hint appears slowly, stays, and disappears slowly", async ({ page }) => {
  await open(page);
  await expect(page.locator("#hint")).toHaveCSS("animation-duration", "6s");
  expect(await seek(page, 0)).toBe(0);
  for (const part of [0.1, 0.15, 0.85, 0.9]) {
    const opacity = await seek(page, part);
    expect(opacity, `after ${part} of a round`).toBeGreaterThan(0.1);
    expect(opacity, `after ${part} of a round`).toBeLessThan(0.9);
  }
  for (const part of [0.25, 0.5, 0.75]) expect(await seek(page, part), `after ${part} of a round`).toBe(1);
});

test("the hint goes through 19 languages, fills the screen in each, and starts over", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  for (const [index, language] of [...LANGUAGES, "en"].entries()) {
    await seek(page, index + 0.5);
    await expect(hint).toHaveAttribute("lang", language);
    await expect(hint).toHaveCSS("direction", ["ar", "fa", "he"].includes(language) ? "rtl" : "ltr");
    await expectLargestFit(page, "#hint");
  }

  expect(await messageText(page)).toBe("");
  expect(messageParameter(page)).toBeNull();
});

test("the hint goes on while editing until something is typed", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  const message = page.locator("#message");
  await page.locator("#frame").click();
  await expect(message).toBeFocused();
  await seek(page, 1.5);
  await expect(hint).toHaveAttribute("lang", "ja");
  await expect(hint).toBeVisible();
  await expectLargestFit(page, "#hint");

  // Only one caret is visible: the one of the hint, and then the real one.
  const transparent = "rgba(0, 0, 0, 0)";
  await expect(message).toHaveCSS("caret-color", transparent);
  await page.keyboard.type("A");
  await expect(hint).toBeHidden();
  await expect(message).not.toHaveCSS("caret-color", transparent);
  await page.keyboard.press("Backspace");
  await expect(hint).toBeVisible();
  await expect(message).toHaveCSS("caret-color", transparent);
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
  expect(words).toEqual(["Hi", "Big Message", "Lucide · ISC License", "Octicons · MIT License", "Lean QR · MIT License"]);
  // A tooltip would be in one language too.
  await expect(page.locator("body [title]")).toHaveCount(0);
});
