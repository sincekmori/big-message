// Draws the images that are committed under docs/: og.png, favicon.png and apple-touch-icon.png.
// Run it again only when one of the designs below or docs/favicon.svg changes.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const docs = new URL("../docs/", import.meta.url);
const icon = await readFile(new URL("favicon.svg", docs), "utf8");
const browser = await chromium.launch();

async function draw(name, width, height, body, { transparent = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><style>html, body { height: 100%; margin: 0; } svg { display: block; }</style>${body}`);
  await page.screenshot({ path: fileURLToPath(new URL(name, docs)), omitBackground: transparent });
  await page.close();
}

await draw(
  "og.png",
  1200,
  630,
  `<div style="display: grid; place-content: center; height: 100%; background: #facc15; color: #111113;
    font-family: system-ui, sans-serif; text-align: center;">
    <div style="font-size: 216px; font-weight: 900; line-height: 0.92; letter-spacing: -0.04em;">BIG<br>MESSAGE</div>
    <div style="margin-top: 36px; font-size: 40px; font-weight: 600;">Any message, as large as your screen</div>
  </div>`,
);
await draw("favicon.png", 96, 96, icon, { transparent: true });
// iOS rounds the corners itself, so this icon fills the whole square.
await draw("apple-touch-icon.png", 180, 180, `<div style="height: 100%; background: #facc15;">${icon}</div>`);

await browser.close();
