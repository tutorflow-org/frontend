import { defineConfig } from '@playwright/test'
export default defineConfig({
  expect: { timeout: 4500 },
  testDir: 'tests/browser',
  timeout: 35000,
  workers: 1,
  reporter: 'line',
  use: {
    actionTimeout: 4800,
    baseURL: 'http://127.0.0.1:5173',
    locale: 'ru-RU',
    timezoneId: 'Asia/Krasnoyarsk',
    reducedMotion: 'reduce',
    launchOptions: {
      args: ['--lang=ru-RU'],
      executablePath: process.env.CHROMIUM_PATH || undefined,
    },
  },
})
