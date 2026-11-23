import { escapeHtml } from './format'
import { safeRasterDataUri, sanitizeLetterHtml } from './letterHtml'
import type { LetterLanguage, Signature } from '@/types'

const TOKEN = /\{\{\s*([^}]+?)\s*\}\}/g
const SPECIAL = new Set(['today', 'company_name', 'company'])

/** All {{placeholder}} names used in the HTML (unique, original casing). */
export function extractPlaceholders(html: string): string[] {
  const seen = new Map<string, string>()
  for (const m of html.matchAll(TOKEN)) {
    const raw = m[1].trim()
    const key = raw.toLowerCase()
    if (!seen.has(key)) seen.set(key, raw)
  }
  return [...seen.values()]
}

function localeFor(lang: LetterLanguage): string {
  return lang === 'mr' ? 'mr-IN-u-nu-deva' : lang === 'hi' ? 'hi-IN-u-nu-deva' : 'en-IN'
}

export function todayString(lang: LetterLanguage, date: Date = new Date()): string {
  return new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

export interface MergeResult {
  html: string
  missing: string[]   // placeholder names with no value in the row
  plainText: string   // used for length estimates / filename
}

export interface MergeContext {
  language: LetterLanguage
  companyName: string
  signatures?: Signature[]
}

export function mergeTemplate(
  bodyHtml: string,
  row: Record<string, string>,
  ctx: MergeContext,
): MergeResult {
  const lookup = new Map<string, string>()
  for (const [k, v] of Object.entries(row)) lookup.set(k.trim().toLowerCase(), String(v ?? '').trim())

  const missing = new Set<string>()
  const html = sanitizeLetterHtml(bodyHtml).replace(TOKEN, (_all, rawName: string) => {
    const raw = rawName.trim()
    const key = raw.toLowerCase()
    if (key.startsWith('signature:')) {
      const sign = ctx.signatures?.find(s => s.id === raw.slice('signature:'.length))
      const src = sign && safeRasterDataUri(sign.dataUri)
      if (src) return `<img src="${src}" alt="${escapeHtml(sign.name)}" width="150" style="max-width:150px;max-height:75px;object-fit:contain" />`
      missing.add(raw); return ''
    }
    if (key === 'today') return escapeHtml(todayString(ctx.language))
    if (key === 'company_name' || key === 'company') {
      if (ctx.companyName) return escapeHtml(ctx.companyName)
      missing.add(raw); return ''
    }
    const value = lookup.get(key)
    if (value === undefined || value === '') { missing.add(raw); return '' }
    return escapeHtml(value)
  })

  const plainText = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return { html, missing: [...missing], plainText }
}

/** Merge a filename pattern ({{Name}}_{{Employee ID}}_Letter) — unescaped raw, sanitized later. */
export function mergeFilenamePattern(pattern: string, row: Record<string, string>, ctx: MergeContext): string {
  const lookup = new Map<string, string>()
  for (const [k, v] of Object.entries(row)) lookup.set(k.trim().toLowerCase(), String(v ?? '').trim())
  return pattern.replace(TOKEN, (_all, rawName: string) => {
    const key = rawName.trim().toLowerCase()
    if (key === 'today') return todayString(ctx.language)
    if (SPECIAL.has(key)) return ctx.companyName || ''
    return lookup.get(key) ?? ''
  }).replace(/_+/g, '_').replace(/^_|_$/g, '')
}

/** Preview merge: values escaped, missing tokens wrapped in a highlighted <mark>. */
export function mergeTemplatePreview(
  bodyHtml: string,
  row: Record<string, string>,
  ctx: MergeContext,
): { html: string; missing: string[] } {
  const lookup = new Map<string, string>()
  for (const [k, v] of Object.entries(row)) lookup.set(k.trim().toLowerCase(), String(v ?? '').trim())
  const missing = new Set<string>()
  const html = sanitizeLetterHtml(bodyHtml).replace(TOKEN, (_all, rawName: string) => {
    const raw = rawName.trim()
    const key = raw.toLowerCase()
    const mark = () => { missing.add(raw); return `<mark class="ph-missing">{{${escapeHtml(raw)}}}</mark>` }
    if (key.startsWith('signature:')) {
      const sign = ctx.signatures?.find(s => s.id === raw.slice('signature:'.length))
      const src = sign && safeRasterDataUri(sign.dataUri)
      return src
        ? `<img src="${src}" alt="${escapeHtml(sign.name)}" width="150" style="max-width:150px;max-height:75px;object-fit:contain" />`
        : mark()
    }
    if (key === 'today') return escapeHtml(todayString(ctx.language))
    if (key === 'company_name' || key === 'company') return ctx.companyName ? escapeHtml(ctx.companyName) : mark()
    const value = lookup.get(key)
    return value === undefined || value === '' ? mark() : escapeHtml(value)
  })
  return { html, missing: [...missing] }
}
