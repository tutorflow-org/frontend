// Run after npm run build. Render only the local demo in a fresh browser context.
// No API, personal session, database, or running web server is required.
import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const root = new URL('../dist/', import.meta.url)
const directory = new URL('../public/fenloop/screens/', import.meta.url)
const origin = 'https://fenloop.test'
const html = await readFile(new URL('demo.html', root), 'utf8')
const views = {
  home: '/tutor/home',
  schedule: '/tutor/schedule?view=week',
  students: '/tutor/people',
  homework: '/tutor/work',
  finance: '/tutor/finance',
  student: '/student/home',
}
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  for (const [width, height, suffix] of [
    [1320, 800, ''],
    [390, 750, '-mobile'],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 2,
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      reducedMotion: 'reduce',
    })
    await page.clock.setFixedTime(new Date('2026-12-23T07:15:00Z'))
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin === origin && url.pathname === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><style>body{margin:0}iframe{display:block;width:100vw;height:100vh;border:0}</style><iframe></iframe>',
        })
      if (url.origin === origin && /^\/(assets|fenloop)\//.test(url.pathname))
        return route.fulfill({ path: new URL('.' + url.pathname, root).pathname })
      errors.push(url.pathname)
      return route.abort()
    })
    const capture = await page.context().newCDPSession(page)
    for (const [key, path] of Object.entries(views)) {
      await page.goto(origin)
      await page.locator('iframe').evaluate(
        (frame, { html, path }) => {
          frame.dataset.start = path
          frame.srcdoc = html
        },
        { html, path: width === 390 && key === 'schedule' ? '/tutor/schedule?view=day' : path },
      )
      const app = page.frameLocator('iframe')
      await app.locator('main h1').first().waitFor({ timeout: 8000 })
      await app.locator('body').evaluate(async (body) => {
        await body.ownerDocument.fonts.ready
        await Promise.all([...body.querySelectorAll('img')].map((img) => img.decode()))
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      })
      if (errors.length) throw Error(errors.join(', '))
      const { data } = await capture.send('Page.captureScreenshot', {
        format: 'webp',
        quality: 92,
        clip: { x: 0, y: 0, width, height, scale: 2 },
      })
      const filename = key + suffix + '.webp'
      await writeFile(new URL(filename, directory), Buffer.from(data, 'base64'))
      console.log(filename)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
