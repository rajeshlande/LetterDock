import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import JSZip from 'jszip'
import { zipSync } from 'fflate'
import * as XLSX from 'xlsx'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)

function makeOversizedExpandedWorkbook() {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['name'], ['Aarav']]), 'Employees')
  const original = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' })
  const bytes = Buffer.from(original)
  const target = Buffer.from('xl/worksheets/sheet1.xml')
  let found = false
  for (let offset = 0; offset < bytes.length - 46;) {
    const signature = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), offset)
    if (signature < 0) break
    const nameLength = bytes.readUInt16LE(signature + 28)
    const nameStart = signature + 46
    const name = bytes.subarray(nameStart, nameStart + nameLength)
    if (name.equals(target)) {
      // Inflate-size claim is deliberately huge; central-directory metadata can
      // be checked without decompressing or parsing the worksheet payload.
      bytes.writeUInt32LE(65 * 1024 * 1024, signature + 24)
      found = true
      break
    }
    offset = nameStart + nameLength + bytes.readUInt16LE(signature + 30) + bytes.readUInt16LE(signature + 32)
  }
  assert.ok(found, 'worksheet entry found in ZIP central directory')
  return bytes
}

async function makeTooManyEntriesArchive() {
  const zip = new JSZip()
  for (let i = 0; i < 2001; i++) zip.file(`parts/${i}.xml`, 'x')
  return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'STORE' }))
}

function makeUnderreportedExpansionArchive() {
  const payload = new Uint8Array(64 * 1024 * 1024 + 1)
  payload.fill(65)
  const zip = Buffer.from(zipSync({ 'payload.bin': payload }, { level: 1 }))
  assert.equal(zip.readUInt32LE(0), 0x04034b50, 'fixture begins with a ZIP local header')
  zip.writeUInt32LE(1, 22) // understate local-header uncompressed size
  const central = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
  assert.ok(central >= 0, 'fixture has a central-directory entry')
  zip.writeUInt32LE(1, central + 24) // understate central-directory uncompressed size
  assert.ok(zip.length < 1024 * 1024, 'high-ratio fixture remains small on disk')
  return zip
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.goto(`${origin}/LetterDock/#/upload`)
  const input = page.locator('input[type=file][accept=".xlsx,.xls,.csv"]')

  await input.setInputFiles({
    name: 'expanded-bomb.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: makeOversizedExpandedWorkbook(),
  })
  await page.getByText('This spreadsheet expands beyond the 64 MB safety limit. Choose a smaller or simpler file.').waitFor()
  assert.equal(await page.getByText(/rows detected/).count(), 0)

  await input.setInputFiles({
    name: 'too-many-entries.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await makeTooManyEntriesArchive(),
  })
  await page.getByText('This spreadsheet contains more than 2000 archive entries and cannot be opened safely.').waitFor()
  assert.equal(await page.getByText(/rows detected/).count(), 0)

  await input.setInputFiles({
    name: 'underreported-expansion.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: makeUnderreportedExpansionArchive(),
  })
  await page.getByText('This spreadsheet expands beyond the 64 MB safety limit. Choose a smaller or simpler file.').waitFor()
  assert.equal(await page.getByText(/rows detected/).count(), 0)
  console.log('Spreadsheet ZIP metadata, actual expansion and entry-count limits: PASS')
} finally {
  await browser.close()
}
