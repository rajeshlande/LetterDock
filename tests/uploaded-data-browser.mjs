import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
await context.addInitScript(() => { window.confirm = () => true })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
await page.goto(`${origin}/LetterDock/#/upload`, { waitUntil: 'domcontentloaded' })
await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
await page.getByRole('heading', { name: 'Generate letters' }).waitFor({ timeout: 120000 })
await page.goto(`${origin}/LetterDock/#/upload`, { waitUntil: 'domcontentloaded' })
await page.getByRole('heading', { name: 'Uploaded data' }).waitFor({ timeout: 120000 })
const sampleBatch = page.locator('article').filter({ hasText: 'Demo Employees (sample)' }).first()
await sampleBatch.waitFor()
await sampleBatch.getByRole('button', { name: /view rows/i }).click()
await page.getByText('Aarav Deshmukh').waitFor()
await page.getByText('MH-2026-0002').waitFor()
const batchCountBefore = await page.locator('article').count()
await sampleBatch.getByRole('button', { name: /delete batch/i }).click()
await page.waitForFunction(count => document.querySelectorAll('article').length === count - 1, batchCountBefore)
assert.deepEqual(errors, [])
console.log('Upload Excel saved data preview and confirmed batch deletion: PASS')
await browser.close()
