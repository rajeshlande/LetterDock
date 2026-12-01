import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const assetFiles = await readdir(new URL('../dist/assets/', import.meta.url))
const fontFiles = assetFiles.filter(file => file.endsWith('.ttf'))
assert.equal(fontFiles.length, 9, 'all browser and PDF font faces are emitted as standalone files')
const fontUrls = fontFiles.map(file => `${origin}/LetterDock/assets/${file}`)

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/LetterDock/#/templates/new`, { waitUntil: 'domcontentloaded' })
  await page.locator('.tiptap[contenteditable="true"]').waitFor({ timeout: 120000 })
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 120000 })

  // Every shared TTF is in the install-time precache and remains available offline.
  await context.setOffline(true)
  const statuses = await page.evaluate(async urls => Promise.all(urls.map(async url => {
    const response = await fetch(url)
    return response.status
  })), fontUrls)
  assert.deepEqual(statuses, fontUrls.map(() => 200))

  // Exercise the lazily loaded Tiro VFS against the cached files while offline.
  await page.locator('#tpl-lang').selectOption('hi')
  await page.locator('#tpl-font').selectOption('tiro')
  await page.getByRole('button', { name: 'Render PDF pages' }).click({ timeout: 120000 })
  const frame = page.locator('iframe[title="Paginated PDF preview"]')
  await frame.waitFor({ timeout: 120000 })
  const pdfUrl = await frame.getAttribute('src')
  assert.ok(pdfUrl?.startsWith('blob:'))
  const pdf = await page.evaluate(async url => {
    const response = await fetch(url)
    const bytes = new Uint8Array(await response.arrayBuffer())
    return { type: response.headers.get('content-type'), signature: String.fromCharCode(...bytes.slice(0, 4)) }
  }, pdfUrl)
  assert.deepEqual(pdf, { type: 'application/pdf', signature: '%PDF' })
  assert.deepEqual(errors, [])
  console.log('Shared fonts are precached once and Hindi/Tiro PDF preview works offline: PASS')
} finally {
  await browser.close()
}
