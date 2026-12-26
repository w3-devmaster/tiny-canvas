import { defineConfig, devices } from "@playwright/test";

const PORT = 4319;
/** E2E_URL tests a deployed site; BASE_PATH and OUT_DIR test a subpath build. The trailing slash matters. */
const baseURL = process.env.E2E_URL ?? `http://127.0.0.1:${PORT}${process.env.BASE_PATH ?? ""}/`;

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
  webServer: process.env.E2E_URL ? undefined : {
    command: "node scripts/serve.mjs",
    url: baseURL,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
