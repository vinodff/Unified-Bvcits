import { defineConfig } from "@playwright/test";

const production = process.env.PLAYWRIGHT_PRODUCTION === "1";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ??
  (production ? "http://127.0.0.1:3193" : "http://localhost:3000");

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./tmp/playwright",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  use: {
    baseURL,
    viewport: { width: 1366, height: 820 },
    reducedMotion: "reduce",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
    trace: "retain-on-failure",
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    command: production ? "npm start -- --hostname 127.0.0.1 --port 3193" : "npm run dev",
    url: baseURL,
    reuseExistingServer: !production,
    timeout: 120_000,
  },
});
