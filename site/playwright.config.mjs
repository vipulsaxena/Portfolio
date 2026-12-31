import { defineConfig } from "@playwright/test";

const baseURL = process.env.SITE_URL || "http://localhost:8790";
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  timeout: 45_000,
  fullyParallel: true,
  workers: process.env.SITE_URL ? 1 : 4,
  reporter: "line",
  use: { baseURL, launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {} },
  webServer: process.env.SITE_URL ? undefined : [
    { command: "npm run dev:chat", cwd: "..", url: "http://localhost:8787/api/present/live", timeout: 60_000, reuseExistingServer: true },
    { command: "npm run dev:site", cwd: "..", url: baseURL + "/about.html", timeout: 60_000, reuseExistingServer: true },
  ],
});
