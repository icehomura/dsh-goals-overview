/**
 * Check the plugin inside a running DSH Web instance: the overlay mounts, the
 * archive route answers, and the card renders. Captures the README screenshots.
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
  await page.waitForTimeout(7_000)
  console.log('overlay hosts:', await page.locator('[data-dsh-goals-overview]').count())
  const archive = await page.evaluate(async () => {
    const response = await fetch('/dsh-goals-overview/archive', { headers: { accept: 'application/json' } })
    const body = await response.json().catch(() => null)
    return { status: response.status, entries: Array.isArray(body?.entries) ? body.entries.length : null }
  })
  console.log('archive route:', JSON.stringify(archive))
  await page.screenshot({ path: 'docs/screenshot-capsule.png' })
  const pill = page.getByRole('button', { name: /展开目标概览|Open goals overview/ })
  if (await pill.count()) {
    await pill.first().click()
    await page.waitForTimeout(1_000)
    await page.screenshot({ path: 'docs/screenshot-card.png', clip: { x: 962, y: 316, width: 404, height: 584 } })
  } else {
    console.log('pill not found')
  }
  console.log('errors:', errors.slice(0, 5))
} finally {
  await browser.close()
}
