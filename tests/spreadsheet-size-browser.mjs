import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Oversized dummy input is rejected using File.size before arrayBuffer/XLSX.read.
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.goto(`${origin}/LetterDock/#/upload`)
  const bytes = 20 * 1024 * 1024 + 1
  await page.locator('input[type=file][accept=".xlsx,.xls,.csv"]').setInputFiles({
    name: 'oversized-dummy.csv', mimeType: 'text/csv', buffer: Buffer.alloc(bytes),
  })
  await page.getByText('This file exceeds the 20 MB limit. Choose a smaller spreadsheet.').waitFor()
  assert.equal(await page.getByText(/rows detected/).count(), 0)
  assert.equal(await page.getByText('Reading workbook…').count(), 0)
  console.log('Spreadsheet size limit rejects oversized file before parsing: PASS')
} finally {
  await browser.close()
}
