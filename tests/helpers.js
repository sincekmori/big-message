import { expect } from "@playwright/test";

export const MIN_FONT_SIZE = 24;
// The size of a phone held upright.
export const TALL = { width: 390, height: 844 };
export const SENTENCE = "The quick brown fox jumps over the lazy dog, and then it takes a long nap under the old oak tree.";
// Too long to fit on any screen, even at the smallest size.
export const LONG_TEXT = Array(60).fill(SENTENCE).join(" ");
export const SITE = "https://sincekmori.github.io/big-message/";

// The same scrambling as in docs/app.js. tests/url.spec.js checks it against fixed examples.
function scramble(bytes) {
  const mix = (input, isUndoing) => {
    let hash = 0x811c9dc5;
    return input.map((byte) => {
      const result = byte ^ (hash >>> 24);
      hash = Math.imul(hash ^ (isUndoing ? byte : result), 0x01000193);
      return result;
    });
  };
  return mix(mix(bytes, false).reverse(), true);
}

export function encodeMessage(text) {
  return scramble(Buffer.from(text)).toString("base64url");
}

// Opens the page with the given message in the URL.
export async function open(page, text) {
  await page.goto(text === undefined ? "./" : `./?message=${encodeMessage(text)}`);
}

// Makes every access to localStorage fail, as browsers do when the reader blocks storage.
export async function blockStorage(page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
      configurable: true,
    });
  });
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
  return page.locator("#message").textContent();
}

// The message in the URL, or null if there is none.
export function messageParameter(page) {
  const code = new URL(page.url()).searchParams.get("message");
  return code && scramble(Buffer.from(code, "base64url")).toString();
}

// Measures how the message, or the element with the given selector, is laid out inside the frame.
export function layout(page, selector = "#message") {
  return page.locator(selector).evaluate((element) => {
    const frame = document.getElementById("frame");
    const outer = frame.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const size = parseFloat(style.fontSize);

    // Would the text still fit if the font were one pixel larger?
    element.style.fontSize = size + 1 + "px";
    const larger = element.getBoundingClientRect();
    element.style.fontSize = "";

    // The edge of a letter that tells on which line it sits. Lines go from right to left in text turned sideways.
    const isSideways = style.writingMode === "vertical-rl";
    const edge = (rect) => (isSideways ? rect.right : rect.top);

    // A word is broken when its letters do not all sit on one line.
    const brokenWords = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const match of node.data.matchAll(/[A-Za-z]+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const edges = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0).map(edge);
        if (Math.max(...edges) - Math.min(...edges) > size / 2) brokenWords.push(match[0]);
      }
    }

    return {
      size,
      isSideways,
      lines: Math.round(parseFloat(style.blockSize) / parseFloat(style.lineHeight)),
      isInside:
        inner.left >= outer.left - 0.5 &&
        inner.right <= outer.right + 0.5 &&
        inner.top >= outer.top - 0.5 &&
        inner.bottom <= outer.bottom + 0.5,
      fitsWhenLarger: larger.width <= outer.width + 0.01 && larger.height <= outer.height + 0.01,
      scrollsVertically: frame.scrollHeight > frame.clientHeight + 1,
      scrollsHorizontally: frame.scrollWidth > frame.clientWidth + 1,
      isTooWide: inner.width > outer.width + 0.5,
      brokenWords,
    };
  });
}

// Checks that the text is as large as it can be without leaving the frame.
export async function expectLargestFit(page, selector) {
  const result = await layout(page, selector);
  expect(result.isInside, "the text stays inside the frame").toBe(true);
  expect(result.fitsWhenLarger, "a larger font would not fit").toBe(false);
  expect(result.size).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
  expect(result.brokenWords).toEqual([]);
  return result;
}
