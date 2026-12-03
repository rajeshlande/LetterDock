import type { Letterhead, LetterheadAlignment, LetterLanguage, Signature, Template } from '@/types'
import { safeRasterDataUri, sanitizeLetterHtml } from './letterHtml'

export const MAX_PORTABLE_FILE_BYTES = 30 * 1024 * 1024
const MAX_TEMPLATE_HTML_CHARS = 5 * 1024 * 1024

export interface PortableTemplatePackage {
  format: 'letterdock-template' | 'letterdock-template-library'
  version: 1
  exportedAt: string
  template?: Template
  templates?: Template[]
}

export interface PortableLetterheadPackage {
  format: 'letterdock-letterhead'
  version: 1
  exportedAt: string
  letterhead: Letterhead
  signatures: Array<Pick<Signature, 'name' | 'dataUri'>>
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isCanonicalTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

function normalizedTemplate(value: unknown): Template {
  if (!isObject(value)) throw new Error('Invalid template entry')
  const t = value
  if (typeof t.name !== 'string' || !t.name.trim() || t.name.length > 200) throw new Error('Template name is missing or too long')
  if (!['en', 'mr', 'hi'].includes(String(t.language))) throw new Error('Unsupported template language')
  if (t.fontFamily !== 'noto' && t.fontFamily !== 'tiro') throw new Error('Unsupported template font')
  if (t.pageSize !== 'A4' && t.pageSize !== 'LETTER') throw new Error('Unsupported template page size')
  if (typeof t.bodyHtml !== 'string' || t.bodyHtml.length > MAX_TEMPLATE_HTML_CHARS) throw new Error('Template content is invalid or too large')
  if (typeof t.filenamePattern !== 'string' || t.filenamePattern.length > 500) throw new Error('Template filename pattern is invalid')
  if (typeof t.whatsappPhoneColumn !== 'string' || t.whatsappPhoneColumn.length > 200 || typeof t.whatsappMessage !== 'string' || t.whatsappMessage.length > 5000) throw new Error('Template message settings are invalid')
  const margins = [t.marginTop, t.marginRight, t.marginBottom, t.marginLeft]
  if (margins.some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100)) throw new Error('Template margins must be between 0 and 100 mm')
  if (typeof t.showLetterhead !== 'boolean' || typeof t.pageNumbers !== 'boolean') throw new Error('Template print settings are invalid')
  return {
    id: typeof t.id === 'string' ? t.id : '', name: t.name.trim(), language: t.language as LetterLanguage,
    fontFamily: t.fontFamily, isDefault: t.isDefault === true, pageSize: t.pageSize,
    marginTop: t.marginTop as number, marginRight: t.marginRight as number,
    marginBottom: t.marginBottom as number, marginLeft: t.marginLeft as number,
    bodyHtml: sanitizeLetterHtml(t.bodyHtml), filenamePattern: t.filenamePattern,
    whatsappPhoneColumn: t.whatsappPhoneColumn, whatsappMessage: t.whatsappMessage,
    showLetterhead: t.showLetterhead, pageNumbers: t.pageNumbers,
    createdAt: typeof t.createdAt === 'string' ? t.createdAt : '',
    updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : '',
  }
}

export function makeTemplatePackage(templates: Template[], asLibrary = templates.length !== 1): PortableTemplatePackage {
  if (templates.length === 0 || (!asLibrary && templates.length !== 1)) throw new Error('Choose one or more templates to export')
  const exportedAt = new Date().toISOString()
  return asLibrary
    ? { format: 'letterdock-template-library', version: 1, exportedAt, templates }
    : { format: 'letterdock-template', version: 1, exportedAt, template: templates[0] }
}

export function parseTemplatePackage(text: string): Template[] {
  const doc: unknown = JSON.parse(text)
  if (!isObject(doc) || doc.version !== 1 || !isCanonicalTimestamp(doc.exportedAt)) throw new Error('Invalid template package')
  if (doc.format === 'letterdock-template' && doc.template) return [normalizedTemplate(doc.template)]
  if (doc.format === 'letterdock-template-library' && Array.isArray(doc.templates) && doc.templates.length > 0 && doc.templates.length <= 500) return doc.templates.map(normalizedTemplate)
  throw new Error('Unsupported template package format')
}

export function makeLetterheadPackage(letterhead: Letterhead, signatures: Signature[]): PortableLetterheadPackage {
  return {
    format: 'letterdock-letterhead', version: 1, exportedAt: new Date().toISOString(), letterhead,
    signatures: signatures.map(({ name, dataUri }) => ({ name, dataUri })),
  }
}

export function parseLetterheadPackage(text: string): PortableLetterheadPackage {
  const doc: unknown = JSON.parse(text)
  if (!isObject(doc) || doc.format !== 'letterdock-letterhead' || doc.version !== 1 || !isCanonicalTimestamp(doc.exportedAt) || !isObject(doc.letterhead) || !Array.isArray(doc.signatures) || doc.signatures.length > 500) throw new Error('Invalid letterhead package')
  const l = doc.letterhead
  const textFields = ['companyName', 'address', 'phone', 'email', 'website'] as const
  if (textFields.some(key => typeof l[key] !== 'string' || (l[key] as string).length > 5000)) throw new Error('Invalid letterhead details')
  if (!['left', 'center', 'right'].includes(String(l.alignment))) throw new Error('Invalid letterhead alignment')
  const logoDataUri = l.logoDataUri === '' ? '' : safeRasterDataUri(String(l.logoDataUri))
  if (logoDataUri === null) throw new Error('Logo must be an embedded PNG, JPEG, or WebP image')
  const signatures = doc.signatures.map((entry: unknown) => {
    if (!isObject(entry) || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 200 || typeof entry.dataUri !== 'string' || entry.dataUri.length > 1024 * 1024 || !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(entry.dataUri) || !safeRasterDataUri(entry.dataUri)) throw new Error('Invalid signature entry')
    return { name: entry.name.trim(), dataUri: entry.dataUri }
  })
  return {
    format: 'letterdock-letterhead', version: 1, exportedAt: doc.exportedAt,
    letterhead: {
      companyName: l.companyName as string, address: l.address as string, phone: l.phone as string,
      email: l.email as string, website: l.website as string, logoDataUri,
      alignment: l.alignment as LetterheadAlignment,
    }, signatures,
  }
}

export function downloadJson(data: object, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
