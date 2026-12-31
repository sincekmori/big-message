import { expect } from "@playwright/test";

export const MIN_FONT_SIZE = 24;
export const SITE = "https://sincekmori.github.io/big-message/";

// Opens a page, by default the English one, with the given message in the URL.
export async function open(page, text, path = "./") {
  await page.goto(text === undefined ? path : `${path}?message=${encodeURIComponent(text)}`);
}

// Opens a URL that may move to another page by itself, and waits until the page in the given language is ready.
export async function openAndSettle(page, url, language) {
  await page.goto(url, { waitUntil: "commit" });
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await page.waitForLoadState("load");
}

// Makes the browser report the given list as navigator.languages. Call it before opening a page.
export async function setLanguages(page, languages) {
  await page.addInitScript((list) => {
    Object.defineProperty(Navigator.prototype, "languages", { get: () => list, configurable: true });
    Object.defineProperty(Navigator.prototype, "language", { get: () => list[0], configurable: true });
  }, languages);
}

// Replaces the clipboard with one that records what is written to it, or that refuses every write.
export async function stubClipboard(page, { fails = false } = {}) {
  await page.addInitScript((shouldFail) => {
    window.copied = [];
    const clipboard = {
      async writeText(text) {
        if (shouldFail) throw new DOMException("Write permission denied.", "NotAllowedError");
        window.copied.push(text);
      },
    };
    Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
  }, fails);
}

export function messageText(page) {
  return page.locator("#message").evaluate((element) => element.textContent);
}

export function messageParameter(page) {
  return new URL(page.url()).searchParams.get("message");
}

// Measures how the message is laid out inside the frame.
export function layout(page) {
  return page.evaluate(() => {
    const frame = document.getElementById("frame");
    const message = document.getElementById("message");
    const outer = frame.getBoundingClientRect();
    const inner = message.getBoundingClientRect();
    const style = getComputedStyle(message);
    const size = parseFloat(style.fontSize);

    // Would the message still fit if the font were one pixel larger?
    const current = frame.style.getPropertyValue("--size");
    frame.style.setProperty("--size", size + 1 + "px");
    const larger = message.getBoundingClientRect();
    frame.style.setProperty("--size", current);

    // A word is broken when its letters do not all sit on one line.
    const brokenWords = [];
    const walker = document.createTreeWalker(message, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const match of node.data.matchAll(/[A-Za-z]+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const tops = [...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => rect.top);
        if (Math.max(...tops) - Math.min(...tops) > size / 2) brokenWords.push(match[0]);
      }
    }

    return {
      size,
      lines: Math.round(inner.height / parseFloat(style.lineHeight)),
      isInside:
        inner.left >= outer.left - 0.5 &&
        inner.right <= outer.right + 0.5 &&
        inner.top >= outer.top - 0.5 &&
        inner.bottom <= outer.bottom + 0.5,
      fitsWhenLarger: larger.width <= outer.width + 0.01 && larger.height <= outer.height + 0.01,
      scrollsVertically: frame.scrollHeight > frame.clientHeight + 1,
      isTooWide: inner.width > outer.width + 0.5,
      brokenWords,
    };
  });
}

// Checks that the message is as large as it can be without leaving the frame.
export async function expectLargestFit(page) {
  const result = await layout(page);
  expect(result.isInside, "the message stays inside the frame").toBe(true);
  expect(result.fitsWhenLarger, "a larger font would not fit").toBe(false);
  expect(result.size).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
  expect(result.brokenWords).toEqual([]);
  return result;
}
