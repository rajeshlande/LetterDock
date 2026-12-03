import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

// Dummy-data regression for the backup → preview / print trust boundary.
// Never runs against a public site; set TEST_ORIGIN to a locally served Pages build.
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const base = `${origin}/LetterDock/#/`
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' })
  await context.addInitScript(() => {
    window.__letterdockAuditHits = []
    window.print = () => {
      window.__letterdockPrintedHtml = document.querySelector('#print-area article')?.innerHTML ?? ''
    }
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('dialog', dialog => dialog.accept())
  await page.goto(base + 'upload')
  await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
  await page.waitForURL(/#\/generate/, { timeout: 120000 })
  await page.goto(base + 'settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download full backup' }).click()
  const backup = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  assert.ok(backup.data.templates.length >= 2)

  const marker = label => `window.__letterdockAuditHits.push('${label}')`
  const formattingTemplate = backup.data.templates[0]
  const signingTemplate = backup.data.templates[1]
  formattingTemplate.body_html += `<p style="text-align:right"><strong>Retained bold</strong></p><p><span style="color:rgb(224, 62, 62);background-color:#fbe4e4">Retained color</span></p><p><a href="https://example.com" target="_blank" onclick="${marker('link')}">Safe link</a><a href="javascript:alert(1)"> unsafe link</a></p><img src="missing" onerror="${marker('template')}"><img src="data:image/png;base64,${btoa('this is not a png')}" onerror="${marker('fake-raster')}">`
  signingTemplate.body_html = '<p>{{signature:audit-sig}} {{signature:good-sig}} {{signature:missing-sig}}</p>'
  backup.data.signatures.push(
    { id: 'audit-sig', name: `Test" onerror="${marker('signature')}`, data_uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pKcAAAAASUVORK5CYII=', created_at: new Date().toISOString() },
    { id: 'good-sig', name: 'Valid signature', data_uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pKcAAAAASUVORK5CYII=', created_at: new Date().toISOString() },
  )
  for (const [key, value] of [
    ['company_name', `Safe Co<img src="missing" onerror="${marker('company')}">`],
    ['company_address', `<img src="missing" onerror="${marker('address')}">`],
    ['logo_data_uri', `bad" onerror="${marker('logo')}"`],
  ]) {
    const row = backup.data.settings.find(item => item.key === key)
    assert.ok(row, `Missing setting ${key}`)
    row.value = value
  }
  backup.sha256 = createHash('sha256').update(JSON.stringify(backup.data)).digest('hex')
  await page.locator('input[aria-label="Choose backup file"]').setInputFiles({
    name: 'dummy-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  })
  await page.getByText('Valid backup ready to restore').waitFor({ timeout: 120000 })
  await page.getByRole('checkbox', { name: /I understand this changes data/ }).check()
  await Promise.all([
    page.waitForEvent('load', { timeout: 120000 }),
    page.getByRole('button', { name: 'Restore workspace' }).click(),
  ])

  await page.goto(base + 'generate')
  await page.getByText('Showing 6 of 6').waitFor({ timeout: 120000 })
  await page.getByRole('button').filter({ hasText: formattingTemplate.name }).first().click()
  await page.getByRole('button', { name: 'Preview letter' }).first().click()
  const sheet = page.getByRole('dialog').locator('.letter-sheet')
  await sheet.getByText('Retained bold').waitFor()
  assert.equal(await sheet.locator('strong').filter({ hasText: 'Retained bold' }).count(), 1)
  assert.equal(await sheet.locator('p').filter({ hasText: 'Retained bold' }).evaluate(el => getComputedStyle(el).textAlign), 'right')
  assert.equal(await sheet.getByText('Retained color').evaluate(el => getComputedStyle(el).color), 'rgb(224, 62, 62)')
  assert.equal(await sheet.getByText('Retained color').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(251, 228, 228)')
  assert.equal(await sheet.locator('a[href="https://example.com"]').count(), 1)
  assert.equal(await sheet.locator('a[href^="javascript:"]').count(), 0)
  assert.equal(await sheet.locator('a[onclick], a[target]').count(), 0)
  assert.equal(await sheet.locator('img[onerror]').count(), 0)
  assert.equal(await sheet.locator('img[src="missing"]').count(), 0)
  assert.equal(await sheet.locator('img[src^="data:image/png;base64,"]').count(), 0)
  assert.match(await sheet.innerText(), /Safe Co<img src="missing"/)
  await page.getByRole('button', { name: 'Print' }).click()
  const printed = await page.evaluate(() => window.__letterdockPrintedHtml)
  assert.match(printed, /Retained bold/)
  assert.match(printed, /Safe Co&lt;img/)
  assert.equal(await page.locator('#print-area [onerror], #print-area img[src="missing"]').count(), 0)
  assert.deepEqual(await page.evaluate(() => window.__letterdockAuditHits), [])
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  // A malicious signature name must remain escaped, and a missing signature
  // marker stays visible to the operator.
  await page.getByRole('button').filter({ hasText: signingTemplate.name }).first().click()
  await page.getByRole('button', { name: 'Preview letter' }).first().click()
  const signed = page.getByRole('dialog').locator('.letter-sheet')
  assert.equal(await signed.locator('img').count(), 2)
  assert.equal(await signed.locator('img[onerror]').count(), 0)
  assert.match(await signed.locator('img').first().getAttribute('alt'), /Test.*onerror/)
  assert.ok(await signed.locator('mark.ph-missing').count() > 0)
  assert.deepEqual(await page.evaluate(() => window.__letterdockAuditHits), [])
  assert.deepEqual(errors, [])
  console.log('Backup HTML, letterhead, signature and print sanitization: PASS')
} finally {
  await browser.close()
}
