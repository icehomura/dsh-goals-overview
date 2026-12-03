/**
 * Capture the preview in its expanded and collapsed states.
 * Requires a running `pnpm dev` server; screenshots land in `docs/`.
 */
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const executablePath = process.env.CHROME_PATH
  ?? `${process.env.USERPROFILE}\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe`
const baseUrl = process.env.PREVIEW_URL ?? 'http://localhost:5273/'

await mkdir('docs', { recursive: true })
const browser = await chromium.launch({ executablePath, headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2_500)
  await page.screenshot({ path: 'docs/screenshot-expanded.png' })
  await page.getByRole('button', { name: /收起|Collapse/i }).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: 'docs/screenshot-capsule.png' })
  await page.getByRole('button', { name: /展开|Open/i }).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: 'docs/screenshot-card.png', clip: { x: 852, y: 316, width: 428, height: 572 } })
  console.log('screenshots written to docs/')
} finally {
  await browser.close()
}
