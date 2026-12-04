/**
 * Load the plugin inside a real DSH Web instance and capture the floating ball.
 * Usage: node scripts/verify-live.mjs <url>
 */
import { chromium } from 'playwright-core'

const url = process.argv[2]
if (!url) throw new Error('pass the DSH Web URL')
const executablePath = `${process.env.USERPROFILE}\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe`

const browser = await chromium.launch({ executablePath, headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(8_000)
  console.log('final url:', page.url())
  console.log('title:', await page.title())
  const host = page.locator('[data-dsh-goals-overview]')
  console.log('overlay hosts:', await host.count())
  const text = await page.evaluate(() => {
    const element = document.querySelector('[data-dsh-goals-overview]')
    return element?.shadowRoot?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 400) ?? 'no shadow content'
  })
  console.log('shadow text:', text)
  console.log('injected profile global:', JSON.stringify(await page.evaluate(() => globalThis.__DSH_GOALS_OVERVIEW__ ?? null)))
  await page.screenshot({ path: 'docs/screenshot-live.png' })
  const pill = page.getByRole('button', { name: /展开目标概览|Open goals overview/ })
  if (await pill.count()) {
    await pill.first().click()
    await page.waitForTimeout(1_200)
    await page.screenshot({ path: 'docs/screenshot-live-expanded.png' })
  } else {
    console.log('pill not found')
  }
  console.log('errors:', errors.slice(0, 5))
} finally {
  await browser.close()
}
