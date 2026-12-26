import { defineConfig, devices } from "@playwright/test";

const PORT = 4319;
const baseURL = `http://127.0.0.1:${PORT}`;

/** Runs against the production export: `pnpm build` first. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "webkit",
      use: { ...devices["iPad Pro 11 landscape"], viewport: { width: 1024, height: 768 }, hasTouch: true },
    },
  ],
  webServer: {
    command: "node scripts/serve.mjs",
    url: baseURL,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
