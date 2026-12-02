import { getDb, initDb } from '@/db'

export type RestoreMode = 'replace' | 'merge'
const columns = {
  settings: ['key', 'value'],
  templates: ['id', 'name', 'language', 'font_family', 'is_default', 'page_size', 'margin_top', 'margin_right', 'margin_bottom', 'margin_left', 'body_html', 'filename_pattern', 'whatsapp_phone_column', 'whatsapp_message', 'show_letterhead', 'page_numbers', 'created_at', 'updated_at'],
  batches: ['id', 'filename', 'sheet_name', 'row_count', 'uploaded_at'],
  records: ['id', 'batch_id', 'row_number', 'data', 'filename', 'status', 'error', 'generated_at', 'template_id', 'template_name'],
  signatures: ['id', 'name', 'data_uri', 'created_at'],
  generated_pdfs: ['record_id', 'filename', 'pdf_base64', 'generated_at'],
  whatsapp_status: ['record_id', 'state', 'updated_at'],
} as const
export type BackupTable = keyof typeof columns
export type BackupData = { [K in BackupTable]: Record<string, string | number | null>[] }
export interface BackupFile { format: 'letterdock-workspace'; version: 1; exportedAt: string; data: BackupData; sha256: string }
const names = Object.keys(columns) as BackupTable[]
const encoder = new TextEncoder()
async function hash(data: BackupData) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(data))))
  return [...digest].map(n => n.toString(16).padStart(2, '0')).join('')
}

export async function exportBackup(): Promise<BackupFile> {
  await initDb()
  const data = {} as BackupData
  for (const table of names) {
    const { rows } = await (await getDb()).query(`SELECT ${columns[table].join(', ')} FROM ${table} ORDER BY ${columns[table][0]}`)
    // Columns are hardcoded; the JSON payload contains the complete local workspace.
    Object.assign(data, { [table]: rows })
  }
  return { format: 'letterdock-workspace', version: 1, exportedAt: new Date().toISOString(), data, sha256: await hash(data) }
}

export async function parseBackup(text: string): Promise<BackupFile> {
  const doc: unknown = JSON.parse(text)
  if (!doc || typeof doc !== 'object') throw new Error('Invalid backup file')
  const backup = doc as BackupFile
  // Accept v1 exports from before the rename without changing their schema.
  if (!['letterdock-workspace', 'lettera-workspace'].includes(backup.format) || backup.version !== 1 || !backup.data || typeof backup.data !== 'object') throw new Error('Unsupported backup format/version')
  if (!backup.exportedAt || !Number.isFinite(Date.parse(backup.exportedAt))) throw new Error('Missing export date')
  for (const table of names) {
    const rows = backup.data[table]
    if (!Array.isArray(rows) || rows.length > 100000) throw new Error(`Invalid ${table} data`)
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row) ||
        columns[table].some(col => !(col in row) || !['string', 'number'].includes(typeof row[col]) && row[col] !== null) ||
        Object.keys(row).some(col => !(columns[table] as readonly string[]).includes(col))) throw new Error(`Invalid ${table} row`)
    }
  }
  if (typeof backup.sha256 !== 'string' || await hash(backup.data) !== backup.sha256) throw new Error('Backup integrity check failed')
  // Catch broken references before any modification. Templates can be deleted independently of saved PDFs.
  const batchIds = new Set(backup.data.batches.map(r => r.id))
  const recordIds = new Set(backup.data.records.map(r => r.id))
  if (backup.data.records.some(r => !batchIds.has(r.batch_id)) ||
    backup.data.generated_pdfs.some(r => !recordIds.has(r.record_id)) ||
    backup.data.whatsapp_status.some(r => !recordIds.has(r.record_id))) throw new Error('Backup has missing batch/record references')
  if (backup.data.records.some(r => { try { return !JSON.parse(String(r.data)) || typeof JSON.parse(String(r.data)) !== 'object' } catch { return true } })) throw new Error('Backup contains invalid row data')
  if (backup.data.whatsapp_status.some(r => !['opened', 'confirmed', 'not_sent'].includes(String(r.state)))) throw new Error('Invalid WhatsApp status')
  for (const table of names) {
    const ids = backup.data[table].map(r => r[columns[table][0]])
    if (new Set(ids).size !== ids.length) throw new Error(`Duplicate ${table} IDs`)
  }
  return backup
}

export async function restoreBackup(backup: BackupFile, mode: RestoreMode): Promise<void> {
  if (mode !== 'replace' && mode !== 'merge') throw new Error('Choose a restore mode')
  // Always revalidate, even when a caller bypasses the file picker.
  await parseBackup(JSON.stringify(backup))
  await initDb()
  await (await getDb()).transaction(async tx => {
    if (mode === 'merge') {
      // A re-imported record owns its PDF/status too: never retain a stale local
      // attachment or old manual status if the imported record replaced it.
      for (const record of backup.data.records) {
        await tx.query('DELETE FROM whatsapp_status WHERE record_id=$1', [record.id])
        await tx.query('DELETE FROM generated_pdfs WHERE record_id=$1', [record.id])
      }
    }
    if (mode === 'replace') await tx.exec('TRUNCATE whatsapp_status, generated_pdfs, records, batches, templates, settings, signatures')
    for (const table of names) {
      const cols = columns[table] as readonly string[]
      const primary = cols[0]
      const query = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')})
        ON CONFLICT (${primary}) DO UPDATE SET ${cols.slice(1).map(col => `${col}=excluded.${col}`).join(',')}`
      for (const row of backup.data[table]) await tx.query(query, cols.map(col => row[col]))
    }
  })
  await (await getDb()).syncToFs() // Durable IndexedDB flush before Settings reloads this tab.
  // Reload the UI after success: existing React state and i18n settings can otherwise be stale.
}

export function downloadBackup(backup: BackupFile) {
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `letterdock-workspace-${backup.exportedAt.slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
