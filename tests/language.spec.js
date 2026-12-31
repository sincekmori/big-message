import { expect, test } from "@playwright/test";
import { messageParameter, messageText, open, openAndSettle, setLanguages } from "./helpers.js";

const tricky = "50% off & more? #1 + 日本語 🎉\nsecond line";
const path = (page) => new URL(page.url()).pathname;

for (const [languages, expected] of [
  [["ja"], "ja"],
  [["ja-JP", "en-US"], "ja"],
  [["fr", "ja"], "ja"],
  [["en-US", "ja"], "en"],
  [["fr"], "en"],
]) {
  test(`a browser set to ${JSON.stringify(languages)} gets the ${expected} page`, async ({ page }) => {
    await setLanguages(page, languages);
    await openAndSettle(page, "./?message=Hi", expected);
    expect(path(page)).toBe(expected === "ja" ? "/big-message/ja/" : "/big-message/");
    expect(await messageText(page)).toBe("Hi");
  });
}

test("each page is written in its own language", async ({ page }) => {
  await open(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 2, name: "How to use" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy share URL" })).toHaveAttribute("title", "Copy share URL");
  await expect(page.getByRole("group", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("link", { name: "日本語" })).toHaveAttribute("lang", "ja");

  await open(page, undefined, "ja/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.getByRole("heading", { level: 2, name: "使い方" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "メッセージ" })).toBeVisible();
  await expect(page.getByRole("button", { name: "共有 URL をコピー" })).toHaveAttribute("title", "共有 URL をコピー");
  await expect(page.getByRole("group", { name: "テーマ" })).toBeVisible();
  await expect(page.getByRole("button", { name: "ダークテーマ" })).toBeVisible();
  await expect(page.locator("#hint")).toHaveText("タップまたはクリックして入力");
  await expect(page.getByRole("link", { name: "English" })).toHaveAttribute("lang", "en");
});

test("the Japanese page never moves away by itself", async ({ page }) => {
  await setLanguages(page, ["en-US"]);
  await open(page, "Hi", "ja/");
  await page.waitForTimeout(300);
  expect(path(page)).toBe("/big-message/ja/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
});

test("English chosen with the link wins over a Japanese browser", async ({ page }) => {
  await setLanguages(page, ["ja"]);
  await openAndSettle(page, "./", "ja");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(path(page)).toBe("/big-message/");

  // Opening the address again stays in English.
  await openAndSettle(page, "./?message=Again", "en");
  await page.waitForTimeout(300);
  expect(path(page)).toBe("/big-message/");
  expect(await messageText(page)).toBe("Again");
});

test("Japanese chosen with the link wins over an English browser", async ({ page }) => {
  await setLanguages(page, ["en-US"]);
  await openAndSettle(page, "./", "en");
  await page.getByRole("link", { name: "日本語" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");

  await openAndSettle(page, "./?message=Again", "ja");
  expect(path(page)).toBe("/big-message/ja/");
  expect(await messageText(page)).toBe("Again");
});

test("moving between languages does not change the message", async ({ page }) => {
  await setLanguages(page, ["ja"]);
  // The browser language moves this to the Japanese page.
  await openAndSettle(page, `./?message=${encodeURIComponent(tricky)}`, "ja");
  expect(path(page)).toBe("/big-message/ja/");
  expect(await messageText(page)).toBe(tricky);
  expect(messageParameter(page)).toBe(tricky);

  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await messageText(page)).toBe(tricky);
  expect(messageParameter(page)).toBe(tricky);

  await page.getByRole("link", { name: "日本語" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  expect(await messageText(page)).toBe(tricky);
  expect(messageParameter(page)).toBe(tricky);
});

test("text typed a moment ago is carried to the other language", async ({ page }) => {
  await open(page, "Old");
  await page.locator("#message").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Just typed");
  await page.getByRole("link", { name: "日本語" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  expect(await messageText(page)).toBe("Just typed");
});

test("everything still works when storage is not available", async ({ page }) => {
  await setLanguages(page, ["ja"]);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
      configurable: true,
    });
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await openAndSettle(page, "./?message=Hi", "ja");
  expect(await messageText(page)).toBe("Hi");

  // The theme works for as long as the page is open.
  await page.getByRole("button", { name: "ダークテーマ" }).click();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(11, 11, 12)");

  // Editing works.
  await page.locator("#message").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Typed");
  await expect.poll(() => messageParameter(page)).toBe("Typed");

  // English can still be chosen, and stays chosen while the message is edited and the page is reloaded.
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await messageText(page)).toBe("Typed");
  await page.locator("#frame").click({ position: { x: 10, y: 10 } });
  await page.keyboard.type("!");
  await expect.poll(() => messageParameter(page)).toBe("Typed!");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await messageText(page)).toBe("Typed!");

  expect(errors).toEqual([]);
});
