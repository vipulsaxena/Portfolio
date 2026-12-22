import { defineConfig } from "@playwright/test";
import path from "path";
import { fileURLToPath } from "url";

const qaDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(qaDir, "../..");

export default defineConfig({
  testDir: qaDir,
  testMatch: "*.spec.mjs",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  expect: { timeout: 10000 },
  outputDir: path.join(qaDir, "test-results"),
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: true,
  },
  webServer: {
    command: "npx http-server . -p 4173 -c-1",
    cwd: repoRoot,
    url: "http://127.0.0.1:4173/portfolio27/index.html",
    reuseExistingServer: true,
    timeout: 20000,
  },
});
