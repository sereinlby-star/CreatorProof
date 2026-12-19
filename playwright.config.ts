import { defineConfig, devices } from "@playwright/test";

const origin = "http://127.0.0.1:5173";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  timeout: 45_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    channel: process.env.CREATORPROOF_BROWSER || undefined,
    baseURL: origin,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/start.mjs",
    url: `${origin}/chain/deployment.json`,
    reuseExistingServer: process.env.CREATORPROOF_REUSE_LOCAL === "1",
    timeout: 90_000,
  },
});
