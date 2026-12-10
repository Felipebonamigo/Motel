import { defineConfig, devices } from '@playwright/test'

// Exige banco local no ar, .env.local (scripts/env-local.mjs) e `node scripts/semear.mjs`.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm run dev -w apps/api', url: 'http://127.0.0.1:8787/api/saude', reuseExistingServer: !process.env.CI },
    { command: 'npm run dev -w apps/web -- --host 127.0.0.1', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI },
    // build + preview: o service worker so existe no build (e2e/pwa.spec.ts)
    {
      command: 'npm run build -w apps/web && npm run preview -w apps/web -- --host 127.0.0.1 --port 5174 --strictPort',
      url: 'http://127.0.0.1:5174',
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
})
