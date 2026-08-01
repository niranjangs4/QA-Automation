import { defineConfig, devices } from '@playwright/test'

/**
 * Used by API-driven real executions (headed UI optional via env).
 * Specs are written under .qa-executions/<id>/ and invoked by absolute path.
 */
export default defineConfig({
  testDir: '.',
  testMatch: ['**/*.spec.ts'],
  testIgnore: ['**/node_modules/**', '**/.next/**'],
  workers: 1,
  timeout: 120_000,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    headless: true,
    screenshot: 'on',
    trace: 'off',
    video: 'off',
    actionTimeout: 20_000,
    navigationTimeout: 90_000,
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
