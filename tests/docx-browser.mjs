import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Document, Packer, Paragraph, TextRun } from 'docx'
import JSZip from 'jszip'
import PizZip from 'pizzip'
import { chromium } from 'playwright'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))

try {
  const templateDoc = new Document({ sections: [{ children: [
    new Paragraph({ children: [new TextRun('Dear {{Na'), new TextRun('me}}, ID {{Employee ID}}')] }),
    new Paragraph({ text: 'Company {{company_name}} · Date {{today}}' }),
    new Paragraph({ text: 'Department {{Department}}' }),
  ] }] })
  const source = new Uint8Array(await Packer.toBuffer(templateDoc))
  const file = { name: 'merge-template.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from(source) }

  await page.goto(`${origin}/LetterDock/#/upload`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
  await page.waitForURL(/#\/generate/, { timeout: 120000 })
  await page.locator('#docx-template-file').setInputFiles({ name: 'broken.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('not a zip') })
  await page.getByText('Word template is not a readable DOCX ZIP package.').waitFor()
  assert.equal(await page.getByText('broken.docx').count(), 0)
  await page.locator('#docx-template-file').setInputFiles(file)
  await page.getByText('merge-template.docx').waitFor()
  const downloadPromise = page.waitForEvent('download', { timeout: 120000 })
  await page.getByRole('button', { name: 'Generate Word letters (.zip)' }).click()
  const download = await downloadPromise
  assert.match(download.suggestedFilename(), /-word-letters\.zip$/)
  const archive = await JSZip.loadAsync(await readFile(await download.path()))
  const wordFiles = Object.keys(archive.files).filter(name => name.toLowerCase().endsWith('.docx'))
  assert.equal(wordFiles.length, 6)
  const first = new PizZip(new Uint8Array(await archive.file(wordFiles.find(name => name.includes('Aarav'))).async('uint8array')))
  const xml = first.file('word/document.xml')?.asText() ?? ''
  assert.match(xml, /Aarav Deshmukh/)
  assert.match(xml, /MH-2026-0001/)
  assert.match(xml, /Acme Services Private Limited/)
  assert.doesNotMatch(xml, /\{\{(?:Name|Employee ID|company_name|today|Department)\}\}/)
  const second = new PizZip(new Uint8Array(await archive.file(wordFiles.find(name => name.includes('Meera'))).async('uint8array')))
  assert.match(second.file('word/document.xml')?.asText() ?? '', /People &amp; Culture/)
  assert.deepEqual(errors, [])
  console.log('DOCX mail merge, split-run placeholders, company/date fields, and batch ZIP: PASS')
} finally {
  await browser.close()
}
