import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests against a running app. They never start a server and never touch production data:
 *   backend:  cd backend && DEBUG=true venv/bin/python -m scripts.seed_plans --port 8000
 *   frontend: NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 npm run build && npx next start -p 3000
 *   tests:    npm run test:e2e        (E2E_BASE_URL defaults to http://localhost:3000)
 * Set E2E_PLANS=off when the build was made with NEXT_PUBLIC_PLANS_ENABLED=false.
 */
const chromium = process.env.E2E_CHROMIUM || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    launchOptions: chromium ? { executablePath: chromium, args: ["--no-sandbox"] } : {},
  },
});
