import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, serviceWorkers: 'block' })
await context.addInitScript(() => {
  window.__openedChats = []
  window.__shared = []
  window.open = url => { window.__openedChats.push(url); return { opener: null } }
  Object.defineProperty(navigator, 'canShare', { value: ({ files }) => files?.length === 1 })
  Object.defineProperty(navigator, 'share', { value: async ({ files, text }) => {
    window.__shared.push({ filename: files[0].name, type: files[0].type, size: files[0].size, text })
  } })
})
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
await page.goto(`${origin}/LetterDock/#/upload`, { waitUntil: 'domcontentloaded' })
await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
await page.goto(`${origin}/LetterDock/#/templates`, { waitUntil: 'domcontentloaded' })
await page.getByText('Appointment Letter (English)').first().waitFor({ timeout: 120000 })
// Editor roundtrip tests persistent template fields and per-row preview.
await page.goto(`${origin}/LetterDock/#/templates/new`, { waitUntil: 'domcontentloaded' })
await page.locator('#wa-col').waitFor({ timeout: 120000 })
await page.locator('#wa-col').fill('Phone')
await page.locator('#wa-tpl-message').fill('Dear {{Name}}, your letter from {{company_name}} is ready.')
await page.getByRole('button', { name: 'Preview', exact: true }).first().click()
await page.getByText('Message preview for sample row').first().waitFor()
assert.match(await page.locator('body').innerText(), /Dear .*your letter from/)
await page.goto(`${origin}/LetterDock/#/generate`, { waitUntil: 'domcontentloaded' })
await page.getByRole('button', { name: /Generate remaining/i }).click({ timeout: 120000 })
await page.getByRole('button', { name: 'WhatsApp' }).first().waitFor({ timeout: 120000 })
await page.getByRole('button', { name: 'WhatsApp' }).first().click()
await page.locator('#wa-message').waitFor()
const message = await page.locator('#wa-message').inputValue()
assert.match(message, /Hello /)
await page.getByRole('button', { name: /Share PDF \+ message/i }).click()
const shared = await page.evaluate(() => window.__shared)
assert.equal(shared.length, 1)
assert.match(shared[0].filename, /\.pdf$/)
assert.equal(shared[0].type, 'application/pdf')
assert.ok(shared[0].size > 1000)
assert.equal(shared[0].text, message)
await page.locator('#wa-phone').fill('bad')
assert.equal(await page.getByRole('button', { name: /Download PDF \+ open WhatsApp chat/i }).isDisabled(), true)
await page.locator('#wa-phone').fill('+91 98765 43210')
const downloadPromise = page.waitForEvent('download')
await page.getByRole('button', { name: /Download PDF \+ open WhatsApp chat/i }).click()
const dl = await downloadPromise
assert.match(dl.suggestedFilename(), /\.pdf$/)
const chats = await page.evaluate(() => window.__openedChats)
assert.match(chats[0], /^https:\/\/wa\.me\/919876543210\?text=/)
assert.equal(new URL(chats[0]).searchParams.get('text'), message)
await page.getByRole('button', { name: 'I sent it' }).click()
await page.getByText('Marked sent by you · unverified').first().waitFor()
await page.getByRole('button', { name: 'Close' }).click()
await page.goto(`${origin}/LetterDock/#/history`, { waitUntil: 'domcontentloaded' })
await page.getByRole('button', { name: 'WhatsApp' }).first().click({ timeout: 120000 })
await page.locator('#wa-message').waitFor()
assert.match(await page.locator('#wa-message').inputValue(), /Hello [^\n]+\nPlease find your appointment letter attached/)
assert.deepEqual(errors, [])
console.log('Mobile editor, generated PDF share payload, addressed download fallback, History: PASS')
await browser.close()
