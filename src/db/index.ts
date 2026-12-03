import type { PGlite } from '@electric-sql/pglite'
import type { Batch, BatchWithStats, HistoryItem, Letterhead, LetterheadAlignment, LetterFont, RecordRow, RecordStatus, Signature, Template } from '@/types'
import { SEED_TEMPLATES, DEFAULT_LETTERHEAD } from './seedTemplates'

const DDL = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  font_family TEXT NOT NULL DEFAULT 'noto',
  is_default INTEGER NOT NULL DEFAULT 0,
  page_size TEXT NOT NULL DEFAULT 'A4',
  margin_top REAL NOT NULL DEFAULT 18,
  margin_right REAL NOT NULL DEFAULT 20,
  margin_bottom REAL NOT NULL DEFAULT 18,
  margin_left REAL NOT NULL DEFAULT 20,
  body_html TEXT NOT NULL DEFAULT '',
  filename_pattern TEXT NOT NULL DEFAULT '{{Name}}_{{Employee ID}}_Letter',
  whatsapp_phone_column TEXT NOT NULL DEFAULT 'Phone',
  whatsapp_message TEXT NOT NULL DEFAULT '',
  show_letterhead INTEGER NOT NULL DEFAULT 1,
  page_numbers INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  sheet_name TEXT NOT NULL DEFAULT '',
  row_count INTEGER NOT NULL DEFAULT 0,
  uploaded_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  data TEXT NOT NULL,
  filename TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  generated_at TEXT,
  template_id TEXT,
  template_name TEXT
);
CREATE TABLE IF NOT EXISTS signatures (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  data_uri TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS whatsapp_status (
  record_id TEXT PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('opened', 'confirmed', 'not_sent')),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS generated_pdfs (
  record_id TEXT PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  pdf_base64 TEXT NOT NULL,
  generated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_records_batch ON records(batch_id);
CREATE INDEX IF NOT EXISTS idx_records_status ON records(status);
`

// Preserve the original IndexedDB directory across rebranding; changing it would orphan existing workspaces.
let dbPromise: Promise<PGlite> | null = null

/** Load and create the browser database engine only when a database call is made. */
export function getDb(): Promise<PGlite> {
  dbPromise ??= import('@electric-sql/pglite').then(({ PGlite }) => new PGlite('idb://lettera-bulk-db'))
  return dbPromise
}

let readyPromise: Promise<void> | null = null

async function seedIfEmpty() {
  const t = await (await getDb()).query<{ n: number }>('SELECT COUNT(*)::int AS n FROM templates')
  if ((t.rows[0]?.n ?? 0) === 0) {
    const now = new Date().toISOString()
    for (const s of SEED_TEMPLATES) {
      await (await getDb()).query(
        `INSERT INTO templates (id, name, language, is_default, body_html, filename_pattern, whatsapp_phone_column, whatsapp_message, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [crypto.randomUUID(), s.name, s.language, s.isDefault ? 1 : 0, s.bodyHtml, s.filenamePattern, s.whatsappPhoneColumn, s.whatsappMessage, now, now],
      )
    }
  }
  const s = await (await getDb()).query<{ n: number }>('SELECT COUNT(*)::int AS n FROM settings')
  if ((s.rows[0]?.n ?? 0) === 0) {
    for (const [k, v] of Object.entries(DEFAULT_LETTERHEAD)) {
      await (await getDb()).query('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', [k, v])
    }
    await (await getDb()).query('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', ['ui_language', 'en'])
  }
}

export function initDb(): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      await (await getDb()).exec(DDL)
      await (await getDb()).exec("ALTER TABLE records ADD COLUMN IF NOT EXISTS template_id TEXT; ALTER TABLE records ADD COLUMN IF NOT EXISTS template_name TEXT; ALTER TABLE templates ADD COLUMN IF NOT EXISTS font_family TEXT NOT NULL DEFAULT 'noto'; ALTER TABLE templates ADD COLUMN IF NOT EXISTS whatsapp_phone_column TEXT NOT NULL DEFAULT 'Phone'; ALTER TABLE templates ADD COLUMN IF NOT EXISTS whatsapp_message TEXT NOT NULL DEFAULT ''; ")
      await seedIfEmpty()
    })()
  }
  return readyPromise
}

// ---------- helpers ----------
const nowIso = () => new Date().toISOString()

/* eslint-disable @typescript-eslint/no-explicit-any */
const mapTemplate = (r: any): Template => ({
  id: r.id, name: r.name, language: r.language, fontFamily: (r.font_family === 'tiro' ? 'tiro' : 'noto') as LetterFont, isDefault: !!r.is_default,
  pageSize: r.page_size, marginTop: r.margin_top, marginRight: r.margin_right,
  marginBottom: r.margin_bottom, marginLeft: r.margin_left,
  bodyHtml: r.body_html, filenamePattern: r.filename_pattern,
  whatsappPhoneColumn: r.whatsapp_phone_column ?? 'Phone', whatsappMessage: r.whatsapp_message ?? '',
  showLetterhead: !!r.show_letterhead, pageNumbers: !!r.page_numbers,
  createdAt: r.created_at, updatedAt: r.updated_at,
})
const mapBatch = (r: any): Batch => ({ id: r.id, filename: r.filename, sheetName: r.sheet_name, rowCount: r.row_count, uploadedAt: r.uploaded_at })
const mapRecord = (r: any): RecordRow => ({
  id: r.id, batchId: r.batch_id, rowNumber: r.row_number,
  data: typeof r.data === 'string' ? JSON.parse(r.data) : r.data,
  filename: r.filename ?? null, status: r.status, error: r.error ?? null, generatedAt: r.generated_at ?? null,
  templateId: r.template_id ?? null, templateName: r.template_name ?? null, whatsappState: r.whatsapp_state ?? null,
})
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------- reusable signature images ----------
export async function listSignatures(): Promise<Signature[]> {
  await initDb()
  const { rows } = await (await getDb()).query<{ id: string; name: string; data_uri: string; created_at: string }>(
    'SELECT * FROM signatures ORDER BY created_at ASC')
  return rows.map(r => ({ id: r.id, name: r.name, dataUri: r.data_uri, createdAt: r.created_at }))
}

export async function addSignature(name: string, dataUri: string): Promise<Signature> {
  await initDb()
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/i.test(dataUri)) throw new Error('Use a PNG or JPEG signature')
  const signature = { id: crypto.randomUUID(), name: name.trim(), dataUri, createdAt: nowIso() }
  if (!signature.name) throw new Error('Enter a signature name')
  await (await getDb()).query('INSERT INTO signatures (id, name, data_uri, created_at) VALUES ($1,$2,$3,$4)',
    [signature.id, signature.name, signature.dataUri, signature.createdAt])
  return signature
}

export async function deleteSignature(id: string): Promise<void> {
  await initDb()
  await (await getDb()).query('DELETE FROM signatures WHERE id=$1', [id])
}

// ---------- settings ----------
export async function getSettings(): Promise<Record<string, string>> {
  await initDb()
  const { rows } = await (await getDb()).query<{ key: string; value: string }>('SELECT key, value FROM settings')
  return Object.fromEntries(rows.map(r => [r.key, r.value]))
}

export async function setSettings(entries: Record<string, string>): Promise<void> {
  await initDb()
  for (const [k, v] of Object.entries(entries)) {
    await (await getDb()).query('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [k, v])
  }
}

export async function getLetterhead(): Promise<Letterhead> {
  const s = await getSettings()
  return {
    companyName: s.company_name ?? '',
    address: s.company_address ?? '',
    phone: s.company_phone ?? '',
    email: s.company_email ?? '',
    website: s.company_website ?? '',
    logoDataUri: s.logo_data_uri ?? '',
    alignment: (['left', 'center', 'right'].includes(s.company_alignment) ? s.company_alignment : 'left') as LetterheadAlignment,
  }
}

// ---------- templates ----------
export async function listTemplates(): Promise<Template[]> {
  await initDb()
  const { rows } = await (await getDb()).query('SELECT * FROM templates ORDER BY is_default DESC, updated_at DESC')
  return rows.map(mapTemplate)
}

export async function getTemplate(id: string): Promise<Template | null> {
  await initDb()
  const { rows } = await (await getDb()).query('SELECT * FROM templates WHERE id = $1', [id])
  return rows[0] ? mapTemplate(rows[0]) : null
}

export async function saveTemplate(t: Partial<Template> & { id?: string }): Promise<Template> {
  await initDb()
  const id = t.id ?? crypto.randomUUID()
  const existing = t.id ? await getTemplate(t.id) : null
  const ts = nowIso()
  if (!existing) {
    await (await getDb()).query(
      `INSERT INTO templates (id, name, language, is_default, page_size, margin_top, margin_right, margin_bottom, margin_left, body_html, filename_pattern, show_letterhead, page_numbers, created_at, updated_at, font_family, whatsapp_phone_column, whatsapp_message)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [id, t.name ?? 'Untitled template', t.language ?? 'en', t.isDefault ? 1 : 0, t.pageSize ?? 'A4',
       t.marginTop ?? 18, t.marginRight ?? 20, t.marginBottom ?? 18, t.marginLeft ?? 20,
       t.bodyHtml ?? '', t.filenamePattern ?? '{{Name}}_Letter', t.showLetterhead === false ? 0 : 1, t.pageNumbers === false ? 0 : 1, ts, ts, t.fontFamily ?? 'noto', t.whatsappPhoneColumn ?? 'Phone', t.whatsappMessage ?? ''],
    )
  } else {
    await (await getDb()).query(
      `UPDATE templates SET name=$2, language=$3, is_default=$4, page_size=$5, margin_top=$6, margin_right=$7, margin_bottom=$8, margin_left=$9,
       body_html=$10, filename_pattern=$11, show_letterhead=$12, page_numbers=$13, updated_at=$14, font_family=$15, whatsapp_phone_column=$16, whatsapp_message=$17 WHERE id=$1`,
      [id, t.name ?? existing.name, t.language ?? existing.language, t.isDefault ? 1 : 0, t.pageSize ?? existing.pageSize,
       t.marginTop ?? existing.marginTop, t.marginRight ?? existing.marginRight, t.marginBottom ?? existing.marginBottom, t.marginLeft ?? existing.marginLeft,
       t.bodyHtml ?? existing.bodyHtml, t.filenamePattern ?? existing.filenamePattern,
       (t.showLetterhead ?? existing.showLetterhead) ? 1 : 0, (t.pageNumbers ?? existing.pageNumbers) ? 1 : 0, ts, t.fontFamily ?? existing.fontFamily, t.whatsappPhoneColumn ?? existing.whatsappPhoneColumn, t.whatsappMessage ?? existing.whatsappMessage],
    )
  }
  if (t.isDefault) await setDefaultTemplate(id)
  return (await getTemplate(id))!
}

export async function setDefaultTemplate(id: string): Promise<void> {
  await initDb()
  await (await getDb()).query('UPDATE templates SET is_default = CASE WHEN id = $1 THEN 1 ELSE 0 END', [id])
}

export async function deleteTemplate(id: string): Promise<void> {
  await initDb()
  await (await getDb()).query('DELETE FROM templates WHERE id = $1', [id])
}

// ---------- batches & records ----------
export async function createBatch(filename: string, sheetName: string, rows: Record<string, string>[]): Promise<Batch> {
  await initDb()
  const id = crypto.randomUUID()
  const ts = nowIso()
  await (await getDb()).transaction(async tx => {
    await tx.query('INSERT INTO batches (id, filename, sheet_name, row_count, uploaded_at) VALUES ($1,$2,$3,$4,$5)',
      [id, filename, sheetName, rows.length, ts])
    for (let i = 0; i < rows.length; i++) {
      await tx.query('INSERT INTO records (id, batch_id, row_number, data, status) VALUES ($1,$2,$3,$4,$5)',
        [crypto.randomUUID(), id, i + 1, JSON.stringify(rows[i]), 'pending'])
    }
  })
  return { id, filename, sheetName, rowCount: rows.length, uploadedAt: ts }
}

export async function listBatches(): Promise<BatchWithStats[]> {
  await initDb()
  const { rows } = await (await getDb()).query(`
    SELECT b.*,
      (SELECT COUNT(*)::int FROM records r WHERE r.batch_id = b.id AND r.status = 'generated') AS generated_count,
      (SELECT COUNT(*)::int FROM records r WHERE r.batch_id = b.id AND r.status = 'failed') AS failed_count
    FROM batches b ORDER BY b.uploaded_at DESC`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return rows.map((r: any) => ({ ...mapBatch(r), generatedCount: r.generated_count, failedCount: r.failed_count }))
}

export async function deleteBatch(id: string): Promise<void> {
  await initDb()
  await (await getDb()).query('DELETE FROM batches WHERE id = $1', [id])
}

export async function listRecords(batchId: string): Promise<RecordRow[]> {
  await initDb()
  const { rows } = await (await getDb()).query('SELECT r.*, w.state AS whatsapp_state FROM records r LEFT JOIN whatsapp_status w ON w.record_id=r.id WHERE r.batch_id = $1 ORDER BY r.row_number', [batchId])
  return rows.map(mapRecord)
}

export async function markRecord(
  id: string,
  patch: { status: RecordStatus; error?: string | null; filename?: string | null; templateId?: string | null; templateName?: string | null },
): Promise<void> {
  await initDb()
  await (await getDb()).query(
    `UPDATE records SET status=$2, error=$3, filename=$4,
       template_id=COALESCE($6, template_id), template_name=COALESCE($7, template_name),
       generated_at=CASE WHEN $2='generated' THEN $5 ELSE generated_at END WHERE id=$1`,
    [id, patch.status, patch.error ?? null, patch.filename ?? null, nowIso(), patch.templateId ?? null, patch.templateName ?? null])
}

// ---------- generated PDFs ----------
export async function savePdf(recordId: string, filename: string, base64: string): Promise<void> {
  await initDb()
  await (await getDb()).query('DELETE FROM whatsapp_status WHERE record_id=$1', [recordId])
  await (await getDb()).query(
    `INSERT INTO generated_pdfs (record_id, filename, pdf_base64, generated_at) VALUES ($1,$2,$3,$4)
     ON CONFLICT (record_id) DO UPDATE SET filename=excluded.filename, pdf_base64=excluded.pdf_base64, generated_at=excluded.generated_at`,
    [recordId, filename, base64, nowIso()])
}

export async function getPdf(recordId: string): Promise<{ filename: string; pdfBase64: string } | null> {
  await initDb()
  const { rows } = await (await getDb()).query<{ filename: string; pdf_base64: string }>('SELECT filename, pdf_base64 FROM generated_pdfs WHERE record_id = $1', [recordId])
  return rows[0] ? { filename: rows[0].filename, pdfBase64: rows[0].pdf_base64 } : null
}

export async function listHistory(): Promise<HistoryItem[]> {
  await initDb()
  const { rows } = await (await getDb()).query(`
    SELECT r.*, w.state AS whatsapp_state, w.updated_at AS whatsapp_updated_at, b.filename AS batch_filename, b.id AS batch_ref,
      (SELECT COUNT(*)::int FROM generated_pdfs p WHERE p.record_id = r.id) AS has_pdf
    FROM records r JOIN batches b ON b.id = r.batch_id LEFT JOIN whatsapp_status w ON w.record_id = r.id
    ORDER BY COALESCE(r.generated_at, '') DESC, r.row_number ASC`)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return rows.map((r: any) => ({
    ...mapRecord(r),
    batchFilename: r.batch_filename,
    batchId: r.batch_ref,
    hasPdf: (r.has_pdf ?? 0) > 0,
    whatsappState: r.whatsapp_state ?? null, whatsappUpdatedAt: r.whatsapp_updated_at ?? null,
  }))
}

export async function stats() {
  await initDb()
  const t = await (await getDb()).query<{ n: number }>('SELECT COUNT(*)::int AS n FROM templates')
  const b = await (await getDb()).query<{ n: number }>('SELECT COUNT(*)::int AS n FROM batches')
  const g = await (await getDb()).query<{ n: number }>("SELECT COUNT(*)::int AS n FROM records WHERE status = 'generated'")
  const p = await (await getDb()).query<{ n: number }>("SELECT COUNT(*)::int AS n FROM records WHERE status = 'pending'")
  return { templates: t.rows[0]?.n ?? 0, batches: b.rows[0]?.n ?? 0, generated: g.rows[0]?.n ?? 0, pending: p.rows[0]?.n ?? 0 }
}

export async function wipeAll(): Promise<void> {
  await initDb()
  await (await getDb()).exec('TRUNCATE whatsapp_status, generated_pdfs, records, batches, templates, settings, signatures')
  readyPromise = null
  await initDb() // re-seed defaults (3 templates + letterhead) so the app is usable right after
}

// A Web Share resolution only means the OS accepted the handoff, never verified delivery.
export type WhatsAppState = 'opened' | 'confirmed' | 'not_sent'
export async function setWhatsAppState(recordId: string, state: WhatsAppState): Promise<void> {
  await initDb()
  await (await getDb()).query(`INSERT INTO whatsapp_status (record_id, state, updated_at) VALUES ($1,$2,$3)
    ON CONFLICT (record_id) DO UPDATE SET state=excluded.state, updated_at=excluded.updated_at`, [recordId, state, nowIso()])
}

export async function getWhatsAppState(recordId: string): Promise<WhatsAppState | null> {
  await initDb()
  const { rows } = await (await getDb()).query<{ state: WhatsAppState }>('SELECT state FROM whatsapp_status WHERE record_id=$1', [recordId])
  return rows[0]?.state ?? null
}
