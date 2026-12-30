import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e", fullyParallel: false, workers: 1,
  use: { trace: "retain-on-failure", browserName: process.env.PLAYWRIGHT_WEBKIT === "1" ? "webkit" : "chromium" },
  projects: [
    { name: "public", testMatch: ["dashboard.spec.ts", "font.spec.ts"], use: { baseURL: "http://127.0.0.1:3107" } },
    { name: "engine", testMatch: "engine.spec.ts", use: { baseURL: "http://127.0.0.1:3108" } },
    { name: "engine-ui", testMatch: ["trades.spec.ts", "freshness.spec.ts"], use: { baseURL: "http://127.0.0.1:3110" } },
    { name: "sgov", testMatch: "sgov.spec.ts", use: { baseURL: "http://127.0.0.1:3109" } },
  ],
  webServer: [
    { command: "node scripts/start-e2e.mjs", url: "http://127.0.0.1:3107/healthz", reuseExistingServer: false,
      env: { HOSTNAME: "127.0.0.1", PORT: "3107", NEXT_TELEMETRY_DISABLED: "1" } },
    { command: "node scripts/start-e2e.mjs --engine", url: "http://127.0.0.1:3108/healthz", reuseExistingServer: false,
      env: { HOSTNAME: "127.0.0.1", PORT: "3108", NEXT_TELEMETRY_DISABLED: "1" } },
    // Isolate additional UI scenarios without changing the application's per-process read limit.
    { command: "node scripts/start-e2e.mjs --engine", url: "http://127.0.0.1:3110/healthz", reuseExistingServer: false,
      env: { HOSTNAME: "127.0.0.1", PORT: "3110", NEXT_TELEMETRY_DISABLED: "1" } },
    { command: "node scripts/start-e2e.mjs --engine --sgov", url: "http://127.0.0.1:3109/healthz", reuseExistingServer: false,
      env: { HOSTNAME: "127.0.0.1", PORT: "3109", NEXT_TELEMETRY_DISABLED: "1" } },
  ],
});
