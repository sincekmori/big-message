import { expect, test } from "@playwright/test";
import { messageText, open, stubClipboard } from "./helpers.js";

// Links that people have already sent have to keep working, so these examples must never change.
const LINKS = {
  SGVsbG8: "Hello",
  "8J-OiSDjgYrjgoHjgafjgajjgYY_": "🎉 おめでとう?",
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
  // The first is not base64, and the second ends in the middle of a letter.
  for (const broken of ["Hello", "44G"]) {
    await page.goto(`./?message=${broken}`);
    expect(await messageText(page), broken).toBe("");
    await expect(page.locator("#hint")).toBeVisible();
  }
});
