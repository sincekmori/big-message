import { expect, test } from "@playwright/test";
import { encodeMessage, messageText, open, stubClipboard } from "./helpers.js";

// Links that people have already sent have to keep working, so these examples must never change.
const LINKS = {
  "8JWCTDY": "Hello",
  "4pcp_2u3": "Hello!",
  "i_JYtOoBglUIj94_CrUMO4yHu7EmuxNo_85O_GA9pw": "お誕生日おめでとう🎉",
};

test("a link shows its message", async ({ page }) => {
  for (const [code, text] of Object.entries(LINKS)) {
    await page.goto(`./?message=${code}`);
    expect(await messageText(page)).toBe(text);
  }
});

test("the page writes the same links", async ({ page, baseURL }) => {
  await stubClipboard(page);
  await open(page);
  for (const text of Object.values(LINKS)) {
    await page.locator("#message").fill(text);
    await page.getByRole("button", { name: "Copy share URL" }).click();
  }
  const links = Object.keys(LINKS).map((code) => `${baseURL}?message=${code}`);
  await expect.poll(() => page.evaluate(() => window.copied)).toEqual(links);
});

test("a link that is damaged or written by hand opens an empty page", async ({ page }) => {
  const [code] = Object.keys(LINKS);
  for (const broken of [code.slice(0, -1), code.replace("W", "X"), "Hello", "Hello%20world", "%E3%81%82", "%", ""]) {
    await page.goto(`./?message=${broken}`);
    expect(await messageText(page), broken).toBe("");
    await expect(page.locator("#hint")).toBeVisible();
  }
});

test("a very long message survives the way through the URL", async ({ page }) => {
  const text = "大きなメッセージ🎉\n".repeat(300).trimEnd();
  await open(page, text);
  expect(await messageText(page)).toBe(text);
  expect(encodeMessage(text)).toMatch(/^[\w-]+$/);
});
