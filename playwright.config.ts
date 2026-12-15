import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const exe = process.env.CHROME_PATH ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined)
export default defineConfig({
  testDir: 'e2e', timeout: 90_000, workers: 2, retries: process.env.CI ? 1 : 0, reporter: 'list',
  use: { baseURL: 'http://localhost:4199/ovnis/', launchOptions: { executablePath: exe }, viewport: { width: 1280, height: 860 }, locale: 'en-US', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4199 --strictPort', url: 'http://localhost:4199/ovnis/', env: { VITE_CHECK_I18N: '1' }, timeout: 120_000, reuseExistingServer: false },
})
