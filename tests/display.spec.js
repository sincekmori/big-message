import { expect, test } from "@playwright/test";
import { MIN_FONT_SIZE, expectLargestFit, layout, messageParameter, messageText, open } from "./helpers.js";

const sentence = "The quick brown fox jumps over the lazy dog, and then it takes a long nap under the old oak tree.";

test("a short word fills the screen", async ({ page }) => {
  await open(page, "Hi");
  expect(await messageText(page)).toBe("Hi");
  const result = await expectLargestFit(page);
  expect(result.lines).toBe(1);
  expect(result.size).toBeGreaterThan(200);
});

test("a sentence wraps between words and fills the screen", async ({ page }) => {
  await open(page, sentence);
  expect(await messageText(page)).toBe(sentence);
  const result = await expectLargestFit(page);
  expect(result.lines).toBeGreaterThan(1);
});

test("a few paragraphs still fit without breaking a word", async ({ page }) => {
  const text = Array(4).fill(sentence).join(" ");
  await open(page, text);
  expect(await messageText(page)).toBe(text);
  await expectLargestFit(page);
});

test("text that does not fit at the smallest size scrolls", async ({ page }) => {
  const text = Array(60).fill(sentence).join(" ");
  await open(page, text);
  expect(await messageText(page)).toBe(text);
  const result = await layout(page);
  expect(result.size).toBe(MIN_FONT_SIZE);
  expect(result.scrollsVertically).toBe(true);
  expect(result.isTooWide).toBe(false);
  expect(result.brokenWords).toEqual([]);

  // The beginning of the text is reachable, and the frame really scrolls.
  const frame = page.locator("#frame");
  const top = await page.evaluate(() => {
    const frame = document.getElementById("frame");
    return document.getElementById("message").getBoundingClientRect().top - frame.getBoundingClientRect().top;
  });
  expect(top).toBeGreaterThanOrEqual(-0.5);
  await frame.evaluate((element) => element.scrollTo(0, 500));
  expect(await frame.evaluate((element) => element.scrollTop)).toBe(500);
});

test("only a word that is too wide at the smallest size is broken", async ({ page }) => {
  const longWord = "Loooooooooong".repeat(30);
  await open(page, `Hello ${longWord} world`);
  const result = await layout(page);
  expect(result.size).toBe(MIN_FONT_SIZE);
  expect(result.isTooWide).toBe(false);
  expect(result.brokenWords).toEqual([longWord]);
});

test("Japanese text fills the screen", async ({ page }) => {
  await open(page, "こんにちは、世界");
  expect(await messageText(page)).toBe("こんにちは、世界");
  await expectLargestFit(page);
});

test("long Japanese text wraps and fits", async ({ page }) => {
  const text = "吾輩は猫である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。".repeat(4);
  await open(page, text);
  expect(await messageText(page)).toBe(text);
  const result = await expectLargestFit(page);
  expect(result.lines).toBeGreaterThan(1);
});

test("emoji are shown as they are", async ({ page }) => {
  const text = "🎉 Party 👨‍👩‍👧‍👦 🇯🇵 👍🏽";
  await open(page, text);
  expect(await messageText(page)).toBe(text);
  await expectLargestFit(page);
});

test("line breaks are kept", async ({ page }) => {
  await open(page, "One\nTwo\nThree");
  expect(await messageText(page)).toBe("One\nTwo\nThree");
  expect((await expectLargestFit(page)).lines).toBe(3);

  await open(page, "A\n\nB");
  expect(await messageText(page)).toBe("A\n\nB");
  expect((await expectLargestFit(page)).lines).toBe(3);
});

test("HTML in the message is shown as plain text", async ({ page }) => {
  const text = '<b>bold</b><img src="x" onerror="window.injected = true"><script>window.injected = true</script>';
  await open(page, text);
  expect(await messageText(page)).toBe(text);
  await expect(page.locator("#message *")).toHaveCount(0);
  await expect(page.locator("#message")).toContainText("<b>bold</b>");
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await expectLargestFit(page);
});

test("the size is calculated again when the screen changes", async ({ page }) => {
  await open(page, "Resize me");
  const before = await expectLargestFit(page);
  const viewport = page.viewportSize();

  // Turn the screen on its side.
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  await expect.poll(async () => (await layout(page)).size).not.toBe(before.size);
  await expectLargestFit(page);

  await page.setViewportSize({ width: 320, height: 480 });
  await expect.poll(async () => (await layout(page)).isInside).toBe(true);
  await expectLargestFit(page);
});

test("the full-screen area is exactly as tall as the screen", async ({ page }) => {
  await open(page, "Hi");
  const heights = await page.evaluate(() => ({
    stage: document.getElementById("stage").getBoundingClientRect().height,
    window: window.innerHeight,
  }));
  expect(heights.stage).toBe(heights.window);
});

test("an empty message shows a hint that never reaches the URL", async ({ page }) => {
  await open(page);
  const hint = page.locator("#hint");
  await expect(hint).toBeVisible();
  await expect(hint).toHaveText("Tap or click to type a message");
  expect(await messageText(page)).toBe("");
  const faint = await hint.evaluate((element) => getComputedStyle(element).color);
  const normal = await page.locator("#message").evaluate((element) => getComputedStyle(element).color);
  expect(faint).not.toBe(normal);

  // Start and stop editing without typing anything.
  await page.locator("#frame").click();
  await expect(page.locator("#message")).toBeFocused();
  await expect(hint).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(hint).toBeVisible();
  await page.waitForTimeout(500);
  expect(messageParameter(page)).toBeNull();
  expect(await messageText(page)).toBe("");

  await open(page, "Hi");
  await expect(hint).toBeHidden();
});
