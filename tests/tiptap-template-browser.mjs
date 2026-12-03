import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import PizZip from 'pizzip'
import Docxtemplater from 'docxtemplater'
import { createCanvas } from '@napi-rs/canvas'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4176'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const name = `Tiptap letter features ${Date.now()}`

try {
  await page.goto(`${origin}/LetterDock/#/templates/new`, { waitUntil: 'domcontentloaded' })
  const editor = page.locator('.tiptap[contenteditable="true"]')
  await editor.waitFor({ timeout: 120000 })
  assert.match(await editor.innerText(), /\{\{Name\}\}/)

  await editor.click()
  await page.keyboard.press('Control+End')
  await page.getByRole('button', { name: '{{Department}}' }).click()
  assert.match(await editor.innerText(), /\{\{Department\}\}/)

  // Common inline styling, Tiptap TextStyleKit attributes, and safe highlight.
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.getByRole('button', { name: 'Bold' }).click()
  await page.getByRole('button', { name: 'Highlight' }).click()
  const color = page.getByLabel('Text color')
  await color.evaluate(el => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '#c02020')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.getByLabel('Text highlight color').evaluate(el => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '#f1e4ff')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.getByLabel('Font family').selectOption('Georgia')
  await page.getByLabel('Font size').selectOption('18px')
  await page.getByLabel('Line height').selectOption('1.5')
  assert.match(await editor.innerHTML(), /<strong>/)
  assert.match(await editor.innerHTML(), /<mark/)
  assert.match(await editor.innerHTML(), /color:\s*rgb\(192, 32, 32\)/i)
  assert.match(await editor.innerHTML(), /background-color:\s*rgb\(241, 228, 255\)/i)

  // Find and replace is editor-local; the keyboard shortcut opens its field and preserves placeholders.
  await editor.click()
  await page.keyboard.press('Control+f')
  assert.equal(await page.getByLabel('Find text').evaluate(el => el === document.activeElement), true)
  await page.getByLabel('Find text').fill('Dear')
  await page.getByLabel('Replace with').fill('Greetings')
  await page.getByRole('button', { name: 'Replace all' }).click()
  assert.match(await editor.innerText(), /Greetings/)
  assert.match(await editor.innerText(), /\{\{Name\}\}/)
  await page.getByRole('button', { name: 'Undo' }).click()
  assert.match(await editor.innerText(), /Dear/)
  await page.getByRole('button', { name: 'Redo' }).click()
  assert.match(await editor.innerText(), /Greetings/)

  page.once('dialog', dialog => dialog.accept('https://example.com/letter'))
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.getByRole('button', { name: 'Add link' }).click()
  assert.ok(await editor.locator('a[href="https://example.com/letter"]').count() > 0)

  // Only small embedded raster images are accepted by the editor upload path.
  await editor.click()
  await page.keyboard.press('Control+End')
  const pixelCanvas = createCanvas(2, 2)
  pixelCanvas.getContext('2d').fillStyle = '#2563eb'
  pixelCanvas.getContext('2d').fillRect(0, 0, 2, 2)
  await page.locator('input[type="file"][accept="image/png,image/jpeg,image/webp"]').setInputFiles({
    name: 'pixel.png', mimeType: 'image/png', buffer: pixelCanvas.toBuffer('image/png'),
  })
  await editor.locator('img[src^="data:image/png;base64,"]').waitFor()
  await editor.click()
  await page.keyboard.press('Control+End')
  await page.getByRole('button', { name: 'Insert table' }).click()
  const table = editor.locator('table')
  await table.waitFor()
  await page.getByRole('button', { name: 'Add table row' }).click()
  await page.getByRole('button', { name: 'Add table column' }).click()
  assert.equal(await table.locator('tr').count(), 4)
  assert.equal(await table.locator('tr').first().locator('th,td').count(), 3)
  assert.match(await page.getByText(/words · .* characters/).textContent(), /\d+ words · \d+ characters/)

  await page.locator('#tpl-name').fill(name)
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  const sheet = page.locator('.letter-sheet')
  await sheet.getByText('Greetings').waitFor()
  assert.match(await sheet.innerText(), /Aarav Deshmukh/)
  assert.equal(await sheet.locator('img[src^="data:image/png;base64,"]').count(), 1)
  assert.ok(await sheet.locator('strong mark').count() > 0)
  assert.ok(await sheet.locator('a[href="https://example.com/letter"]').count() > 0)
  assert.equal(await sheet.locator('a[href^="javascript:"]').count(), 0)
  assert.equal(await sheet.locator('table tr').count(), 4)
  await page.getByRole('button', { name: 'Render PDF pages' }).click()
  const pdfFrame = page.locator('iframe[title="Paginated PDF preview"]')
  await pdfFrame.waitFor({ timeout: 120000 })
  const pdfUrl = await pdfFrame.getAttribute('src')
  assert.ok(pdfUrl?.startsWith('blob:'), 'paginated preview is a generated PDF blob')
  const pdfInfo = await page.evaluate(async url => {
    const response = await fetch(url)
    const bytes = new Uint8Array(await response.arrayBuffer())
    return { type: response.headers.get('content-type'), size: bytes.length, signature: String.fromCharCode(...bytes.slice(0, 4)) }
  }, pdfUrl)
  assert.equal(pdfInfo.type, 'application/pdf')
  assert.ok(pdfInfo.size > 1000)
  assert.equal(pdfInfo.signature, '%PDF')
  const wordDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export Word template' }).click()
  const wordFile = await wordDownload
  const wordZip = new PizZip(new Uint8Array(await readFile(await wordFile.path())))
  const wordXml = wordZip.file('word/document.xml')?.asText() ?? ''
  assert.match(wordXml, /Greetings/)
  assert.match(wordXml, /Name/)
  const roundTrip = new Docxtemplater(wordZip, { delimiters: { start: '{{', end: '}}' }, paragraphLoop: true, linebreaks: true, parser: tag => ({ get: () => tag.trim() === 'Name' ? 'Round-trip Name' : '' }) })
  roundTrip.render({})
  assert.match(roundTrip.getZip().file('word/document.xml').asText(), /Round-trip Name/)
  assert.match(wordXml, /<w:tbl>/)
  assert.ok(Object.keys(wordZip.files).some(name => name.startsWith('word/media/')), 'embedded template image is exported')
  const styledSpan = sheet.locator('span[style*="color"]').filter({ hasText: 'Greetings' }).first()
  assert.equal(await styledSpan.evaluate(el => getComputedStyle(el).color), 'rgb(192, 32, 32)')
  assert.equal(await styledSpan.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(241, 228, 255)')

  // The paper preview follows the selected page size and print margins.
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.locator('#tpl-page').selectOption('LETTER')
  await page.getByLabel('marginLeft').fill('25')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  const letterSheet = page.locator('.letter-sheet')
  assert.equal(await letterSheet.getAttribute('data-page-size'), 'LETTER')
  assert.match(await letterSheet.getAttribute('style'), /width:\s*215\.9mm/i)
  assert.equal(await letterSheet.evaluate(el => el.style.paddingLeft), '25mm')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.locator('#tpl-page').selectOption('A4')
  await page.getByLabel('marginLeft').fill('20')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()

  await page.getByRole('button', { name: /Save template/i }).click()
  await page.getByRole('heading', { name, exact: true }).waitFor({ timeout: 120000 })
  await page.getByRole('heading', { name, exact: true }).click()
  const reopened = page.locator('.tiptap[contenteditable="true"]')
  await reopened.waitFor({ timeout: 120000 })
  assert.match(await reopened.innerText(), /\{\{Name\}\}/)
  assert.match(await reopened.innerText(), /\{\{Department\}\}/)
  assert.match(await reopened.innerText(), /Greetings/)
  assert.equal(await reopened.locator('img[src^="data:image/png;base64,"]').count(), 1)
  assert.match(await reopened.innerHTML(), /font-family:\s*Georgia/i)
  assert.match(await reopened.innerHTML(), /font-size:\s*18px/i)
  assert.match(await reopened.innerHTML(), /line-height:\s*1\.5/i)
  assert.deepEqual(errors, [])
  console.log('Tiptap letter styles, safe media, search/replace, placeholder preview and save/reopen: PASS')
} finally {
  await browser.close()
}
