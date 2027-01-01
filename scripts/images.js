// Draws the images that are committed: og.png, favicon.png, and apple-touch-icon.png in docs/, and assets/readme.png.
// Run it again only when one of the designs below, docs/favicon.svg, or the look of the page changes.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const docs = new URL("../docs/", import.meta.url);
const icon = await readFile(new URL("favicon.svg", docs), "utf8");
const browser = await chromium.launch();

async function draw(name, width, height, body, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.setContent(`<!doctype html><style>html, body { height: 100%; margin: 0; } svg { display: block; }</style>${body}`);
  await page.screenshot({ path: fileURLToPath(new URL(name, docs)), omitBackground: true });
}

// Takes a picture of the real page with the given message, for use in another image, where it is as wide as shownWidth.
async function show(text, width, height, colorScheme, shownWidth) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme, deviceScaleFactor: 2 });
  await page.goto(`${new URL("index.html", docs)}?message=${Buffer.from(text).toString("base64url")}`);
  return `<img alt="" width="${shownWidth}" src="data:image/png;base64,${(await page.screenshot()).toString("base64")}">`;
}

await draw(
  "og.png",
  1200,
  630,
  `<div style="display: grid; place-content: center; height: 100%; background: #facc15; color: #111113;
    font-family: system-ui, sans-serif; text-align: center;">
    <div style="font-size: 216px; font-weight: 900; line-height: 0.92; letter-spacing: -0.04em;">BIG<br>MESSAGE</div>
  </div>`,
);
await draw("favicon.png", 96, 96, icon);
// iOS rounds the corners itself, so this icon fills the whole square.
await draw("apple-touch-icon.png", 180, 180, `<div style="height: 100%; background: #facc15;">${icon}</div>`);

await draw(
  "../assets/readme.png",
  1280,
  480,
  `<style>
    .card, .devices { display: flex; }
    .card { box-sizing: border-box; height: 100%; padding: 0 56px; align-items: center; justify-content: space-between;
      border-radius: 32px; background: #facc15; color: #111113; font-family: system-ui, sans-serif; }
    h1 { margin: 0; font-size: 66px; font-weight: 900; line-height: 1; letter-spacing: -0.04em; }
    p { margin: 26px 0 0; font-size: 25px; font-weight: 600; line-height: 1.4; }
    .devices { align-items: flex-end; gap: 24px; }
    img { display: block; border-radius: 6px; }
    .lid { margin: 0 24px; padding: 11px; border-radius: 18px 18px 0 0; background: #111113; }
    .base { height: 16px; border-radius: 3px 3px 16px 16px; background: #3f3f46; }
    .phone { padding: 8px; border-radius: 28px; background: #111113; }
    .phone img { border-radius: 20px; }
  </style>
  <div class="card">
    <div>
      <h1>Your message,<br>as big as<br>your screen.</h1>
      <p>Type it. Hold it up like a sign.<br>Share it as a link.</p>
    </div>
    <div class="devices">
      <div><div class="lid">${await show("Happy birthday!", 960, 600, "light", 440)}</div><div class="base"></div></div>
      <div class="phone">${await show("GO!\nGO!\nGO!", 360, 720, "dark", 144)}</div>
    </div>
  </div>`,
  2,
);

await browser.close();
