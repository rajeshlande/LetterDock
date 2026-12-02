import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4175'
const appPath = process.env.APP_PATH ?? '/LetterDock/'
const appBase = `${origin}${appPath}#`
const temp = await mkdtemp(join(tmpdir(), 'letterdock-portable-'))
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' })
await context.addInitScript(() => { window.confirm = () => true })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))

try {
  await page.goto(`${appBase}/templates`, { waitUntil: 'domcontentloaded' })
  const templateName = 'Appointment Letter (English)'
  const exportButton = page.getByRole('button', { name: `Export template ${templateName}` })
  await exportButton.waitFor({ timeout: 120000 })
  const initialCount = await page.getByRole('heading', { name: templateName, exact: true }).count()
  const templateDownload = page.waitForEvent('download')
  await exportButton.click()
  const templateFile = join(temp, 'template.json')
  await (await templateDownload).saveAs(templateFile)
  const templatePackage = JSON.parse(await readFile(templateFile, 'utf8'))
  assert.equal(templatePackage.format, 'letterdock-template')
  assert.equal(templatePackage.template.name, templateName)
  const invalidTemplateDate = { ...templatePackage, exportedAt: '2025-02-30T12:00:00.000Z' }
  const invalidTemplateDateFile = join(temp, 'invalid-template-date.json')
  await writeFile(invalidTemplateDateFile, JSON.stringify(invalidTemplateDate))
  await page.locator('input[aria-label="Import template file"]').setInputFiles(invalidTemplateDateFile)
  await page.getByText(/Template import failed/).waitFor()
  assert.equal(await page.getByRole('heading', { name: templateName, exact: true }).count(), initialCount)
  templatePackage.template.bodyHtml = '<script>window.bad=true</script><p>Portable text</p><img src="https://invalid.example/image.png">'
  const unsafeTemplateFile = join(temp, 'unsafe-template.json')
  await writeFile(unsafeTemplateFile, JSON.stringify(templatePackage))
  await page.locator('input[aria-label="Import template file"]').setInputFiles(unsafeTemplateFile)
  await page.getByText('Imported 1 template(s) as new copies.').waitFor({ timeout: 120000 })
  assert.equal(await page.getByRole('heading', { name: templateName, exact: true }).count(), initialCount + 1)
  assert.equal(await page.evaluate(() => window.bad), undefined)
  await page.getByRole('heading', { name: templateName, exact: true }).last().click()
  const editorBody = page.locator('.ProseMirror')
  await editorBody.waitFor()
  const sanitizedHtml = await editorBody.innerHTML()
  assert.match(sanitizedHtml, /Portable text/)
  assert.doesNotMatch(sanitizedHtml, /<script|invalid\.example/)

  await page.goto(`${appBase}/templates`, { waitUntil: 'domcontentloaded' })
  const libraryDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export template library' }).click()
  const libraryFile = join(temp, 'library.json')
  await (await libraryDownload).saveAs(libraryFile)
  const library = JSON.parse(await readFile(libraryFile, 'utf8'))
  assert.equal(library.format, 'letterdock-template-library')
  assert.ok(library.templates.length >= initialCount)
  const headingsBeforeLibraryImport = await page.getByRole('heading').count()
  await page.locator('input[aria-label="Import template file"]').setInputFiles(libraryFile)
  await page.getByText(`Imported ${library.templates.length} template(s) as new copies.`).waitFor({ timeout: 120000 })
  assert.equal(await page.getByRole('heading').count(), headingsBeforeLibraryImport + library.templates.length)

  await page.goto(`${appBase}/settings`, { waitUntil: 'domcontentloaded' })
  await page.locator('#co-name').fill('Portable Test Company')
  const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII='
  const image = { name: 'portable-test.png', mimeType: 'image/png', buffer: Buffer.from(tinyPng, 'base64') }
  await page.locator('input[accept="image/png,image/jpeg,image/webp"]').setInputFiles(image)
  await page.locator('#signature-name').fill('Portable Test Sign')
  await page.locator('input[accept="image/png,image/jpeg"]').setInputFiles(image)
  await page.getByText('Portable Test Sign', { exact: true }).waitFor()

  const letterheadDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export letterhead + signatures' }).click()
  const letterheadFile = join(temp, 'letterhead.json')
  await (await letterheadDownload).saveAs(letterheadFile)
  const letterheadPackage = JSON.parse(await readFile(letterheadFile, 'utf8'))
  assert.equal(letterheadPackage.format, 'letterdock-letterhead')
  assert.equal(letterheadPackage.letterhead.companyName, 'Portable Test Company')
  assert.match(letterheadPackage.letterhead.logoDataUri, /^data:image\/png;base64,/)
  assert.ok(letterheadPackage.signatures.some(signature => signature.name === 'Portable Test Sign'))
  const invalidLetterheadDate = { ...letterheadPackage, exportedAt: '1' }
  const invalidLetterheadDateFile = join(temp, 'invalid-letterhead-date.json')
  await writeFile(invalidLetterheadDateFile, JSON.stringify(invalidLetterheadDate))
  await page.locator('input[aria-label="Import letterhead"]').setInputFiles(invalidLetterheadDateFile)
  await page.getByText(/Letterhead import failed/).waitFor()
  assert.equal(await page.locator('#co-name').inputValue(), 'Portable Test Company')

  letterheadPackage.letterhead.companyName = 'Imported Portable Company'
  letterheadPackage.signatures.push({ name: 'Imported Extra Sign', dataUri: `data:image/png;base64,${tinyPng}` })
  const importFile = join(temp, 'letterhead-import.json')
  await writeFile(importFile, JSON.stringify(letterheadPackage))
  await page.locator('input[aria-label="Import letterhead"]').setInputFiles(importFile)
  await page.locator('#co-name').waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.querySelector('#co-name')?.value === 'Imported Portable Company')
  await page.getByText('Portable Test Sign', { exact: true }).waitFor()
  await page.getByText('Imported Extra Sign', { exact: true }).waitFor()
  assert.equal(await page.getByText('Portable Test Sign', { exact: true }).count(), 1, 'matching saved signatures are not duplicated on import')
  assert.deepEqual(errors, [])
  console.log('Template individual/library portability; letterhead logo and merged signatures: PASS')
} finally {
  await browser.close()
  await rm(temp, { recursive: true, force: true })
}
