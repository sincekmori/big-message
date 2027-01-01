import { expect, test } from "@playwright/test";
import { expectLargestFit, layout, messageParameter, messageText, open } from "./helpers.js";

// The same as HINT_LETTER_DURATION in docs/app.js.
const LETTER_DURATION = 140;
// Longer than one phrase with its pause and its fade.
const PHRASE_DURATION = 5000;
const LANGUAGES = [
  "en", "ja", "zh-Hans", "es", "ar", "id", "pt-BR", "fr", "ru", "de",
  "vi", "tr", "fa", "th", "it", "ko", "pl", "zh-Hant", "he",
];

// Stops the time, so that the hint changes only when the test says so.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
});

// Notes every step of the hint while the clock runs.
async function record(page, duration) {
  await page.evaluate(() => {
    const frame = document.getElementById("frame");
    const hint = document.getElementById("hint");
    window.steps = [];
    const note = () => {
      const outer = frame.getBoundingClientRect();
      const inner = hint.getBoundingClientRect();
      window.steps.push({
        language: hint.lang,
        text: hint.textContent,
        direction: getComputedStyle(hint).direction,
        isInside: inner.width <= outer.width + 0.01 && inner.height <= outer.height + 0.01,
      });
    };
    note();
    new MutationObserver(note).observe(hint, { childList: true, subtree: true });
  });
  await page.clock.runFor(duration);
  return page.evaluate(() => window.steps);
}

test("the hint is typed letter by letter and always fills the screen", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  const phrase = "Big message";
  for (let count = 1; count <= phrase.length; count++) {
    expect(await hint.textContent()).toBe(phrase.slice(0, count));
    await expectLargestFit(page, "#hint");
    await page.clock.runFor(LETTER_DURATION);
  }
});

test("the hint goes through 19 languages and starts over", async ({ page }) => {
  await open(page);
  const steps = await record(page, PHRASE_DURATION * LANGUAGES.length);
  const phrases = [];
  for (const step of steps) {
    expect(step.isInside, `${step.text} stays inside the frame`).toBe(true);
    const phrase = phrases.at(-1);
    if (phrase?.language === step.language) {
      expect(step.text.startsWith(phrase.text), `${step.text} continues ${phrase.text}`).toBe(true);
      Object.assign(phrase, step);
    } else {
      phrases.push({ ...step });
    }
  }
  expect(phrases.slice(0, LANGUAGES.length + 1).map((phrase) => phrase.language)).toEqual([...LANGUAGES, "en"]);
  const rtl = phrases.slice(0, LANGUAGES.length).filter((phrase) => phrase.direction === "rtl");
  expect(rtl.map((phrase) => phrase.language)).toEqual(["ar", "fa", "he"]);

  expect(await messageText(page)).toBe("");
  expect(messageParameter(page)).toBeNull();
});

test("the hint is not typed for someone who asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const steps = await record(page, PHRASE_DURATION);
  expect(steps.slice(0, 2).map((step) => step.text.replace("\u200b", ""))).toEqual(["Big message", "大きなメッセージ"]);
});

test("the hint stands still while editing and goes on afterwards", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  await page.clock.runFor(LETTER_DURATION * 2);
  await expect(hint).toHaveText("Big");

  // The phrase is finished at once, because the caret takes its size from it.
  await page.locator("#frame").click();
  await expect(page.locator("#message")).toBeFocused();
  await expect(hint).toHaveText("Big message");
  const before = await expectLargestFit(page, "#hint");
  await page.clock.runFor(PHRASE_DURATION * 2);
  await expect(hint).toHaveText("Big message");
  expect(await layout(page, "#hint")).toEqual(before);

  await page.keyboard.press("Escape");
  await expect(page.locator("#message")).not.toBeFocused();
  await page.clock.runFor(PHRASE_DURATION / 2);
  await expect(hint).toHaveAttribute("lang", "ja");
});

test("the hint does not change the size of a message", async ({ page }) => {
  await open(page, "Hi");
  const before = await layout(page);
  await page.clock.runFor(PHRASE_DURATION);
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
  expect(words).toEqual(["Hi", "Big Message", "Lucide · ISC License", "Lean QR · MIT License"]);
  // A tooltip would be in one language too.
  await expect(page.locator("body [title]")).toHaveCount(0);
});
