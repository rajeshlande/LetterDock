import type { Template } from '@/types'
import { todayString } from './merge'

const TOKEN = /\{\{\s*([^}]+?)\s*\}\}/g

/** Case-insensitive Excel header lookup, preserving the original cell text. */
export function columnValue(row: Record<string, string>, column: string): string {
  const key = Object.keys(row).find(k => k.trim().toLowerCase() === column.trim().toLowerCase())
  return key ? String(row[key] ?? '').trim() : ''
}

/** Plain text merge (not HTML): preserves line breaks, emoji and punctuation. */
export function mergeWhatsAppMessage(template: Template, row: Record<string, string>, companyName: string) {
  const missing = new Set<string>()
  const text = template.whatsappMessage.replace(TOKEN, (_match, rawName: string) => {
    const name = rawName.trim()
    const key = name.toLowerCase()
    if (key === 'today') return todayString(template.language)
    if (key === 'company_name' || key === 'company') {
      if (!companyName) missing.add(name)
      return companyName
    }
    const value = columnValue(row, name)
    if (!value) missing.add(name)
    return value
  })
  return { text, missing: [...missing] }
}

/** wa.me accepts country-code digits only; 10-digit local numbers default to India. */
export function normalizeWhatsAppPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 10) digits = `91${digits}`
  return digits.length >= 8 && digits.length <= 15 ? digits : null
}

export function whatsappChatUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
}
