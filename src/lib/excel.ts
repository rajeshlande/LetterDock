import * as XLSX from 'xlsx'

// Keep client-side workbook parsing and conversion bounded before reading the entire file.
export const MAX_SPREADSHEET_BYTES = 20 * 1024 * 1024
export const MAX_SPREADSHEET_ROWS = 1000
export const MAX_SPREADSHEET_COLUMNS = 100

export interface ParsedSheet {
  columns: string[]
  rows: Record<string, string>[]
  totalRows: number
  truncatedRows: boolean
  truncatedColumns: boolean
}

function normaliseHeaders(raw: string[]): string[] {
  const seen = new Map<string, number>()
  return raw.map((h, i) => {
    let name = String(h ?? '').trim()
    if (!name || /^__EMPTY/i.test(name)) name = `Column ${i + 1}`
    const count = seen.get(name.toLowerCase()) ?? 0
    seen.set(name.toLowerCase(), count + 1)
    return count === 0 ? name : `${name}_${count + 1}`
  })
}

export function readSheetNames(data: ArrayBuffer): string[] {
  const wb = XLSX.read(data, { type: 'array', bookSheets: true })
  return wb.SheetNames
}

export function parseSheet(
  data: ArrayBuffer,
  sheetName: string,
  maxRows = MAX_SPREADSHEET_ROWS,
): ParsedSheet {
  const rowLimit = Math.max(0, Math.floor(maxRows))
  // The header is included in sheetRows. Restrict parsing to one selected sheet and
  // at most the header plus the allowed data rows, rather than materialising the
  // full workbook and slicing the resulting array afterwards.
  const wb = XLSX.read(data, {
    type: 'array',
    cellDates: false,
    sheets: [sheetName],
    sheetRows: rowLimit + 1,
  })
  const ws = wb.Sheets[sheetName]
  if (!ws?.['!ref']) {
    return { columns: [], rows: [], totalRows: 0, truncatedRows: false, truncatedColumns: false }
  }

  const originalRange = XLSX.utils.decode_range(ws['!fullref'] ?? ws['!ref'])
  const currentRange = XLSX.utils.decode_range(ws['!ref'])
  const truncatedRows = originalRange.e.r > rowLimit
  const truncatedColumns = originalRange.e.c - originalRange.s.c + 1 > MAX_SPREADSHEET_COLUMNS
  const range = {
    s: currentRange.s,
    e: {
      r: Math.min(currentRange.e.r, currentRange.s.r + rowLimit),
      c: Math.min(currentRange.e.c, currentRange.s.c + MAX_SPREADSHEET_COLUMNS - 1),
    },
  }
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: false,
    range,
  })
  if (aoa.length === 0) {
    return { columns: [], rows: [], totalRows: 0, truncatedRows, truncatedColumns }
  }

  const headers = normaliseHeaders((aoa[0] as unknown[]).map(c => String(c ?? '')))
  const body = aoa.slice(1)
  const rows = body.map(r => {
    const rec: Record<string, string> = {}
    headers.forEach((h, i) => { rec[h] = String((r as unknown[])[i] ?? '').trim() })
    return rec
  }).filter(r => Object.values(r).some(v => v !== ''))

  return { columns: headers, rows, totalRows: body.length, truncatedRows, truncatedColumns }
}
