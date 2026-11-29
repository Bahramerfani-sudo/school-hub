import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-End-Tests gegen den Produktionsbuild (inklusive Service Worker).
 * Lokal: `npm run test:e2e` – Playwright startet `vite preview` automatisch.
 * Eigenes Chrome verwenden: CHROME_PATH=/pfad/zu/chrome npm run test:e2e
 */
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : undefined;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/',
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
    launchOptions,
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: true,
    timeout: 240_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 }, launchOptions }, testIgnore: /mobile\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium', launchOptions }, testMatch: /mobile\.spec\.ts/ },
  ],
});
