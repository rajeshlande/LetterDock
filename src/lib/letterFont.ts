import type { Template } from '@/types'

/** Browser font for the letter body; PDF generation uses a parallel embedded-font mapping. */
export function previewFont(template: Template): string | undefined {
  if (template.language === 'en') return undefined
  if (template.fontFamily === 'tiro') {
    return template.language === 'mr'
      ? "'Tiro Devanagari Marathi', 'Noto Serif Devanagari', serif"
      : "'Tiro Devanagari Hindi', 'Noto Serif Devanagari', serif"
  }
  return "'Noto Serif Devanagari', serif"
}
