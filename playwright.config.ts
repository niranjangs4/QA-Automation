import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  // Pick up specs at root (seed.spec.ts), tests/, and the generated exec tmp dir
  testMatch: ['**/*.spec.ts'],
  testIgnore: ['**/node_modules/**', '**/.next/**'],

  // Use the workspace root so relative paths work for generated specs
  testDir: '.',

  // Single worker to keep execution sequential for headed runs
  workers: 1,

  // Keep test artefacts inside the workspace
  outputDir: 'test-results',

  use: {
    headless: false,
    // 30s per action before considered hung
    actionTimeout: 30_000,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Don't start a web server
  webServer: undefined,
})
