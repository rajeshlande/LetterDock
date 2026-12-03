import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const ctx = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('dialog', d => d.accept())
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
const base = `${origin}/LetterDock/#/`
await page.goto(base + 'upload')
await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
await page.waitForURL(/#\/generate/, { timeout: 120000 })
await page.getByRole('button', { name: /Generate remaining/i }).click({ timeout: 120000 })
await page.getByRole('button', { name: 'WhatsApp' }).first().waitFor({ timeout: 120000 })
await page.getByRole('button', { name: 'WhatsApp' }).first().click()
await page.getByRole('button', { name: 'I sent it' }).click()
await page.getByText('Marked sent by you · unverified').first().waitFor()
await page.goto(base + 'settings')
const choose = page.locator('input[aria-label="Choose backup file"]')
await choose.waitFor({ state: 'attached', timeout: 120000 })
// First export and verify a full structured snapshot.
const save = async () => {
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download full backup' }).click()
  return JSON.parse(readFileSync(await (await dl).path(), 'utf8'))
}
const backup = await save()
assert.equal(backup.format, 'letterdock-workspace')
assert.ok(backup.data.templates.length >= 3)
assert.equal(backup.data.batches.length, 1)
assert.equal(backup.data.records.length, 6)
assert.ok(backup.data.generated_pdfs.length > 0)
assert.equal(backup.data.whatsapp_status.length, 1)
const input = page.locator('input[aria-label="Choose backup file"]')
const file = { name: 'workspace.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) }
const legacy = { ...backup, format: 'lettera-workspace' }
const legacyFile = { name: 'legacy-workspace.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) }
// Add another batch, then merge old backup: no duplicate rows or lost current-only batch.
await page.goto(base + 'upload')
await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
await page.waitForURL(/#\/generate/, { timeout: 120000 })
await page.goto(base + 'history')
await page.getByRole('button', { name: 'WhatsApp' }).first().click({ timeout: 120000 })
await page.getByRole('button', { name: 'Not sent / failed' }).click()
await page.getByText('Not sent / failed · reported').first().waitFor()
await page.goto(base + 'settings')
await input.setInputFiles(legacyFile)
await page.getByText('Valid backup ready to restore').waitFor({ timeout: 120000 })
await page.getByRole('radio', { name: /Merge into current workspace/ }).check()
await page.getByRole('checkbox', { name: /I understand this changes data/ }).check()
await Promise.all([page.waitForEvent('load', { timeout: 120000 }), page.getByRole('button', { name: 'Restore workspace' }).click()])
await page.getByRole('button', { name: 'Download full backup' }).waitFor({ timeout: 120000 })
const merged = await save()
assert.equal(merged.data.batches.length, 2)
assert.equal(merged.data.records.length, 12)
assert.deepEqual(merged.data.whatsapp_status, backup.data.whatsapp_status)
// Replace must remove current-only batch while preserving all backed-up rows and settings.
await input.setInputFiles(file)
await page.getByText('Valid backup ready to restore').waitFor()
await page.getByRole('radio', { name: /Replace current workspace/ }).check()
await page.getByRole('checkbox', { name: /I understand this changes data/ }).check()
await Promise.all([page.waitForEvent('load', { timeout: 120000 }), page.getByRole('button', { name: 'Restore workspace' }).click()])
await page.getByRole('button', { name: 'Download full backup' }).waitFor({ timeout: 120000 })
const replaced = await save()
assert.equal(replaced.data.batches.length, 1)
assert.equal(replaced.data.records.length, 6)
assert.equal(replaced.data.generated_pdfs.length, backup.data.generated_pdfs.length)
assert.deepEqual(replaced.data.whatsapp_status, backup.data.whatsapp_status)
assert.deepEqual(replaced.data.settings, backup.data.settings)
// Bad checksum is rejected before any data changes.
const bad = structuredClone(backup)
bad.data.batches[0].filename = 'tampered'
await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) })
assert.equal(await page.getByText('Valid backup ready to restore').count(), 0)
const rejectInvalidSemantics = async (name, mutate) => {
  const candidate = structuredClone(backup)
  mutate(candidate.data)
  candidate.sha256 = createHash('sha256').update(JSON.stringify(candidate.data)).digest('hex')
  await input.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(candidate)) })
  await page.getByText(/Could not read backup/).last().waitFor()
  assert.equal(await page.getByText('Valid backup ready to restore').count(), 0)
}
await rejectInvalidSemantics('unsupported-language.json', data => { data.templates[0].language = 'xx' })
await rejectInvalidSemantics('unsupported-status.json', data => { data.records[0].status = 'corrupt' })
await rejectInvalidSemantics('invalid-row-data.json', data => { data.records[0].data = '[]' })
await rejectInvalidSemantics('invalid-pdf-data.json', data => { data.generated_pdfs[0].pdf_base64 = btoa('not a PDF') })
await rejectInvalidSemantics('invalid-whatsapp-status.json', data => { data.whatsapp_status[0].updated_at = null })
await rejectInvalidSemantics('invalid-signature.json', data => {
  data.signatures.push({ id: 'bad-signature', name: 'Broken', data_uri: 'not-an-image', created_at: new Date().toISOString() })
})
await rejectInvalidSemantics('signature-wrong-magic.json', data => {
  data.signatures.push({ id: 'wrong-magic', name: 'Not a PNG', data_uri: `data:image/png;base64,${btoa('not a PNG image')}`, created_at: new Date().toISOString() })
})
await rejectInvalidSemantics('invalid-signature-date.json', data => {
  data.signatures.push({ id: 'bad-signature-date', name: 'Broken date', data_uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pKcAAAAASUVORK5CYII=', created_at: 'not-a-timestamp' })
})
await rejectInvalidSemantics('invalid-template-date.json', data => { data.templates[0].created_at = '2025-02-30T12:00:00.000Z' })
await rejectInvalidSemantics('invalid-batch-date.json', data => { data.batches[0].uploaded_at = 'not-a-timestamp' })
await rejectInvalidSemantics('invalid-record-date.json', data => { data.records[0].generated_at = 'not-a-timestamp' })
await rejectInvalidSemantics('invalid-pdf-date.json', data => { data.generated_pdfs[0].generated_at = 'not-a-timestamp' })
await rejectInvalidSemantics('invalid-status-date.json', data => { data.whatsapp_status[0].updated_at = 'not-a-timestamp' })
const invalidExportDate = structuredClone(backup)
invalidExportDate.exportedAt = 'not-a-timestamp'
await input.setInputFiles({ name: 'invalid-export-date.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(invalidExportDate)) })
await page.getByText(/Could not read backup/).last().waitFor()
assert.equal(await page.getByText('Valid backup ready to restore').count(), 0)
assert.deepEqual(errors, [])
console.log('Backup export, integrity/schema checks, merge, replace, reload: PASS')
await browser.close()
