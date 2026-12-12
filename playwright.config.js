import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.js",
  timeout: 90000,
  workers: 2,
  expect: { timeout: 8000 },
  reporter: "line",
  use: {
    headless: true,
    actionTimeout: 12000,
    viewport: { width: 1360, height: 860 },
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "Chrome", use: { browserName: "chromium", channel: "chrome" } },
    {
      name: "Firefox",
      grepInvert: /automated accessibility|every catalog entry/,
      use: { browserName: "firefox" },
    },
    {
      name: "WebKit",
      grepInvert: /automated accessibility|every catalog entry/,
      use: { browserName: "webkit" },
    },
  ],
});
