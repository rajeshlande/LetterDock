import * as XLSX from 'xlsx'

// Keep client-side workbook parsing bounded before reading the entire file.
export const MAX_SPREADSHEET_BYTES = 20 * 1024 * 1024

export interface ParsedSheet {
  columns: string[]
  rows: Record<string, string>[]
  totalRows: number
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

export function parseSheet(data: ArrayBuffer, sheetName: string, maxRows = 1000): ParsedSheet {
  const wb = XLSX.read(data, { type: 'array', cellDates: false })
  const ws = wb.Sheets[sheetName]
  if (!ws) return { columns: [], rows: [], totalRows: 0 }

  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: false })
  if (aoa.length === 0) return { columns: [], rows: [], totalRows: 0 }

  const headers = normaliseHeaders((aoa[0] as unknown[]).map(c => String(c ?? '')))
  const body = aoa.slice(1)
  const rows = body.slice(0, maxRows).map(r => {
    const rec: Record<string, string> = {}
    headers.forEach((h, i) => { rec[h] = String((r as unknown[])[i] ?? '').trim() })
    return rec
  }).filter(r => Object.values(r).some(v => v !== ''))

  return { columns: headers, rows, totalRows: body.length }
}
