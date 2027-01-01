import { expect, test } from "@playwright/test";
import { SITE, open } from "./helpers.js";

test("the page describes itself to search engines", async ({ page }) => {
  await open(page);
  const title = "Big Message: show any message in full-screen text";
  await expect(page).toHaveTitle(title);
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description.length).toBeGreaterThan(40);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", SITE);
  for (const [property, content] of [
    ["og:title", title],
    ["og:description", description],
    ["og:url", SITE],
    ["og:image", `${SITE}og.png`],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
  ]) {
    await expect(page.locator(`meta[property="${property}"]`)).toHaveAttribute("content", content);
  }

  // None of it depends on the message.
  const head = await page.locator("head").innerHTML();
  await open(page, "Secret plans");
  expect(await page.locator("head").innerHTML()).toBe(head);
});

test("pictures explain the app below the full-screen area", async ({ page }) => {
  await open(page, "Hi");
  const heading = page.getByRole("heading");
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText("Big Message");
  // Each picture has a label for screen readers.
  const steps = page.getByRole("list").getByRole("listitem");
  await expect(steps).toHaveCount(4);
  for (const step of await steps.all()) await expect(step.getByRole("img", { name: /./ })).toBeVisible();

  const positions = await page.evaluate(() => ({
    stageBottom: document.getElementById("stage").getBoundingClientRect().bottom,
    headingTop: document.querySelector("h1").getBoundingClientRect().top,
    pageWidth: document.documentElement.scrollWidth,
    windowWidth: document.documentElement.clientWidth,
  }));
  expect(positions.headingTop).toBeGreaterThanOrEqual(positions.stageBottom);
  expect(positions.pageWidth).toBe(positions.windowWidth);
});

test("the icons and the license links load", async ({ page, request }) => {
  await open(page);
  const links = await page
    .locator('link[rel~="icon"], link[rel="apple-touch-icon"], .credit a[href$=".txt"]')
    .evaluateAll((elements) => elements.map((element) => element.href));
  expect(links).toHaveLength(6);
  for (const link of links) expect((await request.get(link)).ok(), link).toBe(true);
});

test("an icon below the full-screen area links to the repository", async ({ page }) => {
  await open(page, "Hi");
  const link = page.getByRole("link", { name: "Source code on GitHub" });
  await expect(link).toHaveAttribute("href", "https://github.com/sincekmori/big-message");
  const box = await link.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(page.viewportSize().height);
  // Large enough for a finger.
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
});

test("every icon-only button has a label", async ({ page }) => {
  await open(page);
  // This includes the buttons that are not on the screen now.
  const buttons = page.locator("button");
  await expect(buttons).toHaveCount(8);
  for (const button of await buttons.all()) {
    await expect(button).toHaveAttribute("aria-label", /./);
    await expect(button.locator("svg").first()).toHaveAttribute("aria-hidden", "true");
  }
});

test("the sitemap lists the page", async ({ request }) => {
  const sitemap = await request.get("sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const locations = [...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  expect(locations).toEqual([SITE]);
});

test("the share image is 1200 by 630", async ({ request }) => {
  const image = await request.get("og.png");
  expect(image.ok()).toBe(true);
  expect(image.headers()["content-type"]).toBe("image/png");
  const bytes = await image.body();
  // A PNG stores its width and height as two 4-byte numbers that start at byte 16.
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
});
