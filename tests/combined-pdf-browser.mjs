import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright'

// Generate dummy letters, then verify one merged PDF and a ZIP of separate PDFs.
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/LetterDock/#/upload`)
  await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
  await page.waitForURL(/#\/generate/, { timeout: 120000 })
  await page.getByRole('button', { name: /Generate remaining/i }).click({ timeout: 120000 })
  await page.getByRole('button', { name: 'WhatsApp' }).first().waitFor({ timeout: 120000 })

  const combinedButton = page.getByRole('button', { name: /Download one PDF \(6\)/ })
  await combinedButton.waitFor({ timeout: 120000 })
  const combinedDownload = page.waitForEvent('download')
  await combinedButton.click()
  const combinedFile = await combinedDownload
  const merged = await PDFDocument.load(readFileSync(await combinedFile.path()))

  const zipDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: /Download separate PDFs \(\.zip\)/ }).click()
  const zipFile = await zipDownload
  const zip = await JSZip.loadAsync(readFileSync(await zipFile.path()))
  const entries = Object.values(zip.files).filter(entry => !entry.dir)
  assert.equal(entries.length, 6, 'ZIP keeps all six letters as separate PDF entries')
  assert.equal(new Set(entries.map(entry => entry.name.toLowerCase())).size, 6, 'ZIP entry names are unique')

  let expectedPages = 0
  for (const entry of entries) {
    assert.match(entry.name, /\.pdf$/i)
    const individual = await PDFDocument.load(await entry.async('nodebuffer'))
    expectedPages += individual.getPageCount()
  }
  assert.equal(merged.getPageCount(), expectedPages, 'Combined PDF contains every page from every separate PDF')

  // History offers the same combined export for the currently filtered records.
  await page.goto(`${origin}/LetterDock/#/history`)
  const historyCombined = page.getByRole('button', { name: /Download one PDF \(6\)/ })
  await historyCombined.waitFor({ timeout: 120000 })
  const historyDownload = page.waitForEvent('download')
  await historyCombined.click()
  const historyPdf = await PDFDocument.load(readFileSync(await (await historyDownload).path()))
  assert.equal(historyPdf.getPageCount(), expectedPages, 'History combined PDF includes the same generated pages')
  assert.deepEqual(errors, [])
  console.log('Combined PDF and separate-PDF ZIP export: PASS')
} finally {
  await browser.close()
}
