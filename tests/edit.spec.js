import { expect, test } from "@playwright/test";
import { expectLargestFit, layout, messageParameter, messageText, open } from "./helpers.js";

test("typing updates the URL, and the text is still there after a reload", async ({ page }) => {
  await open(page);
  await page.locator("#frame").click();
  await expect(page.locator("#message")).toBeFocused();
  await page.keyboard.type("Hello world");
  await expect.poll(() => messageParameter(page)).toBe("Hello world");
  await expectLargestFit(page);

  await page.reload();
  expect(await messageText(page)).toBe("Hello world");
  await expectLargestFit(page);
});

test("a line break typed with Enter is kept in the URL", async ({ page }) => {
  await open(page);
  await page.locator("#frame").click();
  await page.keyboard.type("Hello");
  await page.keyboard.press("Enter");
  await page.keyboard.type("World");
  await expect.poll(() => messageParameter(page)).toBe("Hello\nWorld");
  expect((await layout(page)).lines).toBe(2);

  await page.reload();
  expect(await messageText(page)).toBe("Hello\nWorld");
  expect((await layout(page)).lines).toBe(2);
});

test("an existing message can be changed and cleared", async ({ page }) => {
  await open(page, "Before");
  await page.locator("#message").click();
  await expect(page.locator("#message")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("After 日本語 🎉");
  await expect.poll(() => messageParameter(page)).toBe("After 日本語 🎉");

  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await expect.poll(() => messageParameter(page)).toBeNull();
  await page.keyboard.press("Escape");
  await expect(page.locator("#hint")).toBeVisible();

  await page.reload();
  expect(await messageText(page)).toBe("");
  await expect(page.locator("#hint")).toBeVisible();
});

test("Escape ends editing", async ({ page }) => {
  await open(page, "Hi");
  await page.locator("#message").click();
  await expect(page.locator("#stage")).toHaveClass(/is-editing/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#message")).not.toBeFocused();
  await expect(page.locator("#stage")).not.toHaveClass(/is-editing/);
});

test("a click outside the text ends editing, and the next one starts it again", async ({ page }) => {
  await open(page, "A\nB\nC");
  const message = page.locator("#message");
  const outside = { position: { x: 10, y: 10 } };

  await message.click();
  await expect(message).toBeFocused();
  await page.locator("#frame").click(outside);
  await expect(message).not.toBeFocused();
  await expect(page.locator("#stage")).not.toHaveClass(/is-editing/);

  await page.locator("#frame").click(outside);
  await expect(message).toBeFocused();
  await page.keyboard.type("D");
  await expect.poll(() => messageParameter(page)).toBe("A\nB\nCD");
});

test("the text is not rewritten while it is being edited", async ({ page }) => {
  await open(page);
  await page.locator("#frame").click();
  await page.keyboard.type("abc");
  await page.locator("#message").evaluate((element) => {
    window.typedNode = element.firstChild;
  });
  await page.keyboard.type("def");
  await expect.poll(() => messageParameter(page)).toBe("abcdef");
  const isSameNode = await page.locator("#message").evaluate((element) => element.firstChild === window.typedNode);
  expect(isSameNode).toBe(true);
});

test("typing in a long text does not jump back to its beginning", async ({ page }) => {
  const sentence = "The quick brown fox jumps over the lazy dog, and then it takes a long nap under the old oak tree.";
  await open(page, Array(60).fill(sentence).join(" "));
  const frame = page.locator("#frame");
  await frame.evaluate((element) => element.scrollTo(0, 400));

  // Put the caret into the part of the text that is on screen now, then type.
  await frame.click({ position: { x: 150, y: 300 } });
  await expect(page.locator("#message")).toBeFocused();
  await page.keyboard.type("X");
  await expect.poll(() => messageParameter(page)).toContain("X");
  expect(await frame.evaluate((element) => element.scrollTop)).toBeGreaterThan(300);
});

test("the URL waits for the input method editor to finish", async ({ page }) => {
  await open(page);
  const message = page.locator("#message");
  await page.locator("#frame").click();

  await message.evaluate((element) => element.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })));
  // Stands in for the letters of a conversion that is still going on.
  await page.keyboard.type("nihongo");
  await page.waitForTimeout(600);
  expect(messageParameter(page)).toBeNull();

  await message.evaluate((element) => element.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })));
  await expect.poll(() => messageParameter(page)).toBe("nihongo");
});

test("the text stays above an on-screen keyboard", async ({ page }) => {
  await open(page, "Keyboard");
  const fullHeight = await page.evaluate(() => window.innerHeight);
  const keyboardHeight = 300;
  await page.locator("#message").click();

  // Playwright cannot open a real keyboard, so shrink the visual viewport the way a keyboard does.
  await page.evaluate((height) => {
    Object.defineProperty(window.visualViewport, "height", { get: () => height, configurable: true });
    window.visualViewport.dispatchEvent(new Event("resize"));
  }, fullHeight - keyboardHeight);

  const stage = page.locator("#stage");
  await expect.poll(() => stage.evaluate((element) => element.getBoundingClientRect().height)).toBe(fullHeight - keyboardHeight);
  const bottom = await page.locator("#message").evaluate((element) => element.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(fullHeight - keyboardHeight);
  await expectLargestFit(page);

  await page.keyboard.press("Escape");
  await expect.poll(() => stage.evaluate((element) => element.getBoundingClientRect().height)).toBe(fullHeight);
  await expectLargestFit(page);
});
