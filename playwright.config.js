import { defineConfig } from "@playwright/test";

const port = 4173;
// The same path as on GitHub Pages, so that the tests catch links that only work at the root of a host.
const baseURL = `http://127.0.0.1:${port}/big-message/`;

const desktop = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true };

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL },
  webServer: {
    command: "bun scripts/serve.js",
    url: baseURL,
    env: { PORT: String(port) },
    reuseExistingServer: true,
  },
  projects: [
    { name: "chromium-desktop", use: { browserName: "chromium", ...desktop } },
    { name: "chromium-phone", use: { browserName: "chromium", ...phone } },
    { name: "firefox-desktop", use: { browserName: "firefox", ...desktop } },
    { name: "firefox-phone", use: { browserName: "firefox", ...phone } },
    { name: "webkit-desktop", use: { browserName: "webkit", ...desktop } },
    { name: "webkit-phone", use: { browserName: "webkit", ...phone } },
  ],
});
