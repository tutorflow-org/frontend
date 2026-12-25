import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 5173)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Проверьте E2E_PORT')

export default defineConfig({
  expect: { timeout: 6000 },
  testDir: 'tests/browser',
  timeout: 40000,
  workers: 1,
  reporter: 'line',
  forbidOnly: !!process.env.CI,
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: {
          args: ['--lang=ru-RU'],
          executablePath: process.env.CHROMIUM_PATH || undefined,
        },
      },
    },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  use: {
    actionTimeout: 6000,
    baseURL: 'http://127.0.0.1:' + port,
    locale: 'ru-RU',
    timezoneId: 'Asia/Krasnoyarsk',
    reducedMotion: 'reduce',
  },
})
