import { expect, test } from "@playwright/test";
import { LONG_TEXT, expectLargestFit, layout, messageParameter, messageText, open, stubClipboard } from "./helpers.js";

// A place in the frame that is not on the text.
const OUTSIDE = { position: { x: 10, y: 10 } };

test("with a mouse, an empty page takes what is typed without a click", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "This device has a touch screen.");
  await open(page);
  await expect(page.locator("#stage")).toHaveClass(/is-editing/);
  await page.keyboard.type("Hello");
  expect(await messageText(page)).toBe("Hello");
});

test("with a mouse, a click on an empty page does not end editing", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "This device has a touch screen.");
  await open(page);
  await page.locator("#frame").click(OUTSIDE);
  await expect(page.locator("#message")).toBeFocused();
});

test("with a mouse, an empty page still takes what is typed after a button is clicked", async ({ page, hasTouch }) => {
  test.skip(hasTouch, "This device has a touch screen.");
  await stubClipboard(page);
  await open(page);
  const click = (name) => page.getByRole("button", { name }).click();
  const uses = [
    () => click("Copy share URL"),
    async () => {
      await click("Change theme");
      await click("Dark theme");
    },
    async () => {
      await click("Show QR code");
      await page.locator("#qr-code").click();
    },
  ];
  for (const use of uses) {
    await use();
    await expect(page.locator("#message")).toBeFocused();
    await page.keyboard.type("A");
    expect(await messageText(page)).toBe("A");
    await page.keyboard.press("Backspace");
  }
});

test("on a touch screen, an empty page waits for a tap, and the next one ends editing", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "This device has a mouse.");
  await open(page);
  const message = page.locator("#message");
  await expect(message).not.toBeFocused();
  await page.locator("#frame").tap();
  await expect(message).toBeFocused();
  await page.locator("#frame").tap(OUTSIDE);
  await expect(message).not.toBeFocused();
});

test("a page with a message shows it and waits for a click", async ({ page }) => {
  await open(page, "Hi");
  await expect(page.locator("#message")).not.toBeFocused();
  await page.keyboard.type("X");
  expect(await messageText(page)).toBe("Hi");
});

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

  await message.click();
  await expect(message).toBeFocused();
  await page.locator("#frame").click(OUTSIDE);
  await expect(message).not.toBeFocused();
  await expect(page.locator("#stage")).not.toHaveClass(/is-editing/);

  await page.locator("#frame").click(OUTSIDE);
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
  await open(page, LONG_TEXT);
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
  await page.clock.install();
  await open(page);
  const message = page.locator("#message");
  await page.locator("#frame").click();

  await message.dispatchEvent("compositionstart");
  // Stands in for the letters of a conversion that is still going on.
  await page.keyboard.type("nihongo");
  await page.clock.runFor(600);
  expect(messageParameter(page)).toBeNull();

  await message.dispatchEvent("compositionend");
  await expect.poll(() => messageParameter(page)).toBe("nihongo");
});

test("the text stays above an on-screen keyboard", async ({ page }) => {
  await open(page, "Keyboard");
  const fullHeight = page.viewportSize().height;
  const keyboardHeight = 300;
  await page.locator("#message").click();

  // Playwright cannot open a real keyboard, so shrink the visual viewport the way a keyboard does.
  await page.evaluate((height) => {
    Object.defineProperty(window.visualViewport, "height", { get: () => height, configurable: true });
    window.visualViewport.dispatchEvent(new Event("resize"));
  }, fullHeight - keyboardHeight);

  const stage = page.locator("#stage");
  await expect.poll(async () => (await stage.boundingBox()).height).toBe(fullHeight - keyboardHeight);
  const box = await page.locator("#message").boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(fullHeight - keyboardHeight);
  await expectLargestFit(page);

  await page.keyboard.press("Escape");
  await expect.poll(async () => (await stage.boundingBox()).height).toBe(fullHeight);
  await expectLargestFit(page);
});
