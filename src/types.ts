export type LetterLanguage = 'en' | 'mr' | 'hi'
export type LetterFont = 'noto' | 'tiro'
export type RecordStatus = 'pending' | 'generated' | 'failed'

export interface Template {
  id: string
  name: string
  language: LetterLanguage
  fontFamily: LetterFont
  isDefault: boolean
  pageSize: 'A4' | 'LETTER'
  marginTop: number
  marginRight: number
  marginBottom: number
  marginLeft: number
  bodyHtml: string
  filenamePattern: string
  whatsappPhoneColumn: string
  whatsappMessage: string
  showLetterhead: boolean
  pageNumbers: boolean
  createdAt: string
  updatedAt: string
}

export interface Batch {
  id: string
  filename: string
  sheetName: string
  rowCount: number
  uploadedAt: string
}

export interface BatchWithStats extends Batch {
  generatedCount: number
  failedCount: number
}

export interface RecordRow {
  id: string
  batchId: string
  rowNumber: number
  data: Record<string, string>
  filename: string | null
  status: RecordStatus
  error: string | null
  generatedAt: string | null
  templateId: string | null
  templateName: string | null
  whatsappState?: 'opened' | 'confirmed' | 'not_sent' | null
}

export type LetterheadAlignment = 'left' | 'center' | 'right'

export interface Letterhead {
  companyName: string
  address: string
  phone: string
  email: string
  website: string
  logoDataUri: string
  alignment: LetterheadAlignment
}

export interface HistoryItem extends RecordRow {
  batchFilename: string
  batchId: string
  hasPdf: boolean
  whatsappState: 'opened' | 'confirmed' | 'not_sent' | null
  whatsappUpdatedAt: string | null
}

export interface Signature {
  id: string
  name: string
  dataUri: string
  createdAt: string
}
