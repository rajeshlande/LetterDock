import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import JSZip from 'jszip'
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
  console.log('Spreadsheet ZIP expansion and entry-count limits: PASS')
} finally {
  await browser.close()
}
