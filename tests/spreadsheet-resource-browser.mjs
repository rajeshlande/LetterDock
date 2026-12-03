import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import * as XLSX from 'xlsx'

const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)

// Sparse workbook with declared dimensions beyond both supported import limits.
const worksheet = {
  A1: { t: 's', v: 'name' },
  B1: { t: 's', v: 'department' },
  CW1: { t: 's', v: 'outside_column_limit' },
  A2: { t: 's', v: 'First row' },
  A5000: { t: 's', v: 'Beyond row limit' },
  '!ref': 'A1:CW5000',
}
const workbook = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(workbook, worksheet, 'Resource limits')
const file = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' })
assert.ok(file.byteLength < 1024 * 1024, 'sparse fixture stays small')

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.goto(`${origin}/LetterDock/#/upload`)
  await page.locator('input[type=file][accept=".xlsx,.xls,.csv"]').setInputFiles({
    name: 'sparse-large.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: file,
  })
  await page.getByText('1 rows detected').waitFor()
  await page.getByRole('status').getByText('Only the first 1000 data rows are imported from this sheet.').waitFor()
  await page.getByRole('status').getByText('Only the first 100 columns are imported from this sheet.').waitFor()
  assert.equal(await page.getByText('Columns detected (100)').count(), 1)
  assert.equal(await page.getByText('Beyond row limit').count(), 0)
  assert.equal(await page.getByText('outside_column_limit').count(), 0)

  // The official patched parser must retain legacy XLS support as well as XLSX.
  const legacyWorkbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(legacyWorkbook, XLSX.utils.aoa_to_sheet([['name'], ['Legacy XLS row']]), 'Legacy')
  const legacyFile = XLSX.write(legacyWorkbook, { bookType: 'xls', type: 'buffer' })
  await page.locator('input[type=file][accept=".xlsx,.xls,.csv"]').setInputFiles({
    name: 'legacy.xls',
    mimeType: 'application/vnd.ms-excel',
    buffer: legacyFile,
  })
  await page.getByText('1 rows detected').waitFor()
  await page.getByText('Legacy XLS row').waitFor()
  console.log('Spreadsheet row and column limits plus legacy XLS import: PASS')
} finally {
  await browser.close()
}
