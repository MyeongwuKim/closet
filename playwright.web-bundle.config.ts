import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/web-bundle',
  use: { ...devices['Desktop Chrome'], serviceWorkers: 'block', screenshot: 'only-on-failure' },
  reporter: 'list',
  outputDir: 'test-results/web-bundle',
})
