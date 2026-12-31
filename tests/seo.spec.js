import { expect, test } from "@playwright/test";
import { SITE, open } from "./helpers.js";

const pages = [
  {
    path: "./",
    language: "en",
    url: SITE,
    title: "Big Message: show any message in full-screen text",
    usage: "How to use",
  },
  {
    path: "ja/",
    language: "ja",
    url: `${SITE}ja/`,
    title: "Big Message: メッセージを画面いっぱいに表示",
    usage: "使い方",
  },
];

const head = (page) =>
  page.evaluate(() => {
    const content = (selector) => document.querySelector(selector)?.getAttribute("content") ?? null;
    const href = (selector) => document.querySelector(selector)?.getAttribute("href") ?? null;
    return {
      title: document.title,
      description: content('meta[name="description"]'),
      canonical: href('link[rel="canonical"]'),
      alternates: Object.fromEntries(
        [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((link) => [
          link.getAttribute("hreflang"),
          link.getAttribute("href"),
        ]),
      ),
      ogTitle: content('meta[property="og:title"]'),
      ogDescription: content('meta[property="og:description"]'),
      ogUrl: content('meta[property="og:url"]'),
      ogImage: content('meta[property="og:image"]'),
      ogImageWidth: content('meta[property="og:image:width"]'),
      ogImageHeight: content('meta[property="og:image:height"]'),
    };
  });

for (const expected of pages) {
  test(`the ${expected.language} page describes itself to search engines`, async ({ page }) => {
    await open(page, undefined, expected.path);
    const plain = await head(page);
    expect(plain.title).toBe(expected.title);
    expect(plain.description.length).toBeGreaterThan(40);
    expect(plain.canonical).toBe(expected.url);
    expect(plain.alternates).toEqual({ en: SITE, ja: `${SITE}ja/`, "x-default": SITE });
    expect(plain.ogTitle).toBe(expected.title);
    expect(plain.ogDescription).toBe(plain.description);
    expect(plain.ogUrl).toBe(expected.url);
    expect(plain.ogImage).toBe(`${SITE}og.png`);
    expect([plain.ogImageWidth, plain.ogImageHeight]).toEqual(["1200", "630"]);

    // None of it depends on the message.
    await open(page, "Secret plans", expected.path);
    expect(await head(page)).toEqual(plain);
  });

  test(`the ${expected.language} page explains the app below the full-screen area`, async ({ page }) => {
    await open(page, "Hi", expected.path);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCount(1);
    await expect(heading).toHaveText("Big Message");
    await expect(page.getByRole("heading", { level: 2, name: expected.usage })).toBeVisible();
    await expect(page.locator(".about ol li")).toHaveCount(3);

    const positions = await page.evaluate(() => ({
      stageBottom: document.getElementById("stage").getBoundingClientRect().bottom,
      headingTop: document.querySelector("h1").getBoundingClientRect().top,
    }));
    expect(positions.headingTop).toBeGreaterThanOrEqual(positions.stageBottom);
  });

  test(`the icons and the license link of the ${expected.language} page load`, async ({ page, request }) => {
    await open(page, undefined, expected.path);
    const links = await page.evaluate(() =>
      [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], .credit a[href$=".txt"]')].map(
        (element) => element.href,
      ),
    );
    expect(links).toHaveLength(4);
    for (const link of links) expect((await request.get(link)).ok(), link).toBe(true);
  });
}

test("every icon-only button has a label", async ({ page }) => {
  for (const path of ["./", "ja/"]) {
    await open(page, undefined, path);
    const buttons = page.locator("button");
    await expect(buttons).toHaveCount(4);
    for (const button of await buttons.all()) {
      expect((await button.getAttribute("aria-label")).length).toBeGreaterThan(0);
      await expect(button.locator("svg").first()).toHaveAttribute("aria-hidden", "true");
    }
  }
});

test("the files for crawlers are in place", async ({ request }) => {
  const robots = await request.get("robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain(`Sitemap: ${SITE}sitemap.xml`);

  const sitemap = await request.get("sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const locations = [...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  expect(locations).toEqual([SITE, `${SITE}ja/`]);

  const license = await request.get("LICENSE-lucide.txt");
  expect(license.ok()).toBe(true);
  expect(await license.text()).toContain("ISC License");
});

test("the share image is 1200 by 630", async ({ request }) => {
  const image = await request.get("og.png");
  expect(image.ok()).toBe(true);
  expect(image.headers()["content-type"]).toBe("image/png");
  const bytes = await image.body();
  // A PNG stores its width and height as two 4-byte numbers that start at byte 16.
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
});

test("a folder opened without its last slash keeps the message", async ({ page }) => {
  await page.goto("ja?message=Hi");
  expect(new URL(page.url()).pathname).toBe("/big-message/ja/");
  await expect(page.locator("#message")).toHaveText("Hi");
});
