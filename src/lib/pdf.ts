import pdfMake from 'pdfmake/build/pdfmake'
import * as robotoVfsModule from 'pdfmake/build/vfs_fonts'
import htmlToPdfmake from 'html-to-pdfmake'
import type { Letterhead, LetterLanguage, Template } from '@/types'
import { mergeTemplate, mergeFilenamePattern, todayString } from './merge'
import { safeRasterDataUri } from './letterHtml'
import { sanitizeFilename, uint8ToBase64 } from './format'
import { applyFontFallback, fontRuns } from './scriptSplit'
import { listSignatures } from '@/db'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pm = pdfMake as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const robotoVfs: Record<string, string> = ((robotoVfsModule as any).default ?? robotoVfsModule) as Record<string, string>

const MM_TO_PT = 72 / 25.4
let fontsReady: Promise<void> | null = null

export function ensureFonts(): Promise<void> {
  if (!fontsReady) {
    fontsReady = (async () => {
      const { getDevanagariVfs } = await import('./fontData')
      pm.addVirtualFileSystem({ ...robotoVfs, ...await getDevanagariVfs() })
      pm.addFonts({
        'Noto Serif Devanagari': { normal: 'NotoSerifDevanagari-Regular.ttf', bold: 'NotoSerifDevanagari-Bold.ttf', italics: 'NotoSerifDevanagari-Regular.ttf', bolditalics: 'NotoSerifDevanagari-Bold.ttf' },
        'Noto Sans Devanagari': { normal: 'NotoSansDevanagari-Regular.ttf', bold: 'NotoSansDevanagari-Bold.ttf', italics: 'NotoSansDevanagari-Regular.ttf', bolditalics: 'NotoSansDevanagari-Bold.ttf' },
      })
    })()
  }
  return fontsReady
}

function fontFor(lang: LetterLanguage, family: Template['fontFamily']) {
  if (lang === 'en') return 'Roboto'
  if (family === 'tiro') return lang === 'mr' ? 'Tiro Devanagari Marathi' : 'Tiro Devanagari Hindi'
  return 'Noto Serif Devanagari'
}

let tiroReady: Promise<void> | null = null
function ensureTiroFonts(): Promise<void> {
  if (!tiroReady) tiroReady = (async () => {
    const { getTiroVfs } = await import('./tiroFontData')
    pm.addVirtualFileSystem(await getTiroVfs())
    pm.addFonts({
      'Tiro Devanagari Marathi': { normal: 'TiroDevanagariMarathi-Regular.ttf', bold: 'NotoSerifDevanagari-Bold.ttf', italics: 'TiroDevanagariMarathi-Italic.ttf', bolditalics: 'NotoSerifDevanagari-Bold.ttf' },
      'Tiro Devanagari Hindi': { normal: 'TiroDevanagariHindi-Regular.ttf', bold: 'NotoSerifDevanagari-Bold.ttf', italics: 'TiroDevanagariHindi-Italic.ttf', bolditalics: 'NotoSerifDevanagari-Bold.ttf' },
    })
  })()
  return tiroReady
}

function styleMapFor(font: string) {
  return {
    defaultStyles: {
      font, fontSize: 11.5, lineHeight: 1.35, color: '#111827',
    },
  }
}

function logoToVfsEntry(logoDataUri: string): { name: string; base64: string } | null {
  if (!safeRasterDataUri(logoDataUri)) return null
  const m = logoDataUri.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/)
  if (!m) return null
  const ext = m[1].toLowerCase().replace('jpeg', 'jpg')
  return { name: `letterhead-logo.${ext}`, base64: m[2] }
}

interface BuildArgs {
  template: Template
  row: Record<string, string>
  letterhead: Letterhead
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildContent(mergedHtml: string, font: string): any[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const converted: any = htmlToPdfmake(mergedHtml, styleMapFor(font))
  // html-to-pdfmake may return a single node or an array — normalise
  const arr = Array.isArray(converted) ? converted : [converted]
  const withBase = arr.map(node => (node && typeof node === 'object' ? { font, ...node } : node))
  // Noto Devanagari has no Latin glyphs and vice-versa → per-run script fonts
  return applyFontFallback(withBase, font, 'Roboto')
}

export interface GenerateOutput {
  filename: string
  base64: string
  missing: string[]
}

export async function generateLetterPdf({ template, row, letterhead }: BuildArgs): Promise<GenerateOutput> {
  await ensureFonts()
  if (template.fontFamily === 'tiro' && template.language !== 'en') await ensureTiroFonts()
  const font = fontFor(template.language, template.fontFamily)
  const ctx = { language: template.language, companyName: letterhead.companyName, signatures: await listSignatures() }
  const { html, missing } = mergeTemplate(template.bodyHtml, row, ctx)
  const missingSignatures = missing.filter(name => name.toLowerCase().startsWith('signature:'))
  if (missingSignatures.length) throw new Error(`Missing signature image(s) in template: ${missingSignatures.join(', ')}`)

  const logo = template.showLetterhead ? logoToVfsEntry(letterhead.logoDataUri) : null
  if (logo) pm.addVirtualFileSystem({ [logo.name]: logo.base64 })

  const side = template.pageSize === 'A4' ? 210 * MM_TO_PT : 216 * MM_TO_PT
  const marginRight = template.marginRight * MM_TO_PT
  const marginLeft = template.marginLeft * MM_TO_PT

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const letterheadStack: any[] = []
  if (template.showLetterhead && (letterhead.companyName || letterhead.address || logo)) {
    if (logo) letterheadStack.push({ image: logo.name, width: 54, alignment: letterhead.alignment, margin: [0, 0, 0, 2] })
    if (letterhead.companyName) letterheadStack.push({ text: fontRuns(letterhead.companyName, font, 'Roboto'), alignment: letterhead.alignment, bold: true, fontSize: 15, color: '#182a45' })
    if (letterhead.address) letterheadStack.push({ text: fontRuns(letterhead.address, font, 'Roboto'), alignment: letterhead.alignment, fontSize: 8.5, color: '#475569', margin: [0, 2, 0, 0], lineHeight: 1.25 })
    const contact = [letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).join('   ·   ')
    if (contact) letterheadStack.push({ text: fontRuns(contact, font, 'Roboto'), alignment: letterhead.alignment, fontSize: 8.5, color: '#475569', margin: [0, 1, 0, 0] })
    letterheadStack.push({
      canvas: [{ type: 'line', x1: 0, y1: 4, x2: side - marginLeft - marginRight, y2: 4, lineWidth: 1.4, lineColor: '#b8860b' }],
      margin: [0, 2, 0, 0],
    })
  }
  const letterheadOn = letterheadStack.length > 0

  // pdfmake clips the header to the top page margin, so guarantee enough room
  // for the entire letterhead (including contact line and divider).
  const topMargin = letterheadOn
    ? Math.max(template.marginTop * MM_TO_PT, 12 + 64)
    : template.marginTop * MM_TO_PT
  // pdfmake pageMargins order is [left, top, right, bottom].
  const margins: [number, number, number, number] = [marginLeft, topMargin, marginRight, template.marginBottom * MM_TO_PT]

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const docDefinition: any = {
    pageSize: template.pageSize,
    pageMargins: margins,
    defaultStyle: { font, fontSize: 11.5, lineHeight: 1.35, color: '#111827' },
    styles: {},
    content: buildContent(html, font),
    info: { title: mergeFilenamePattern(template.filenamePattern, row, ctx) },
  }

  if (letterheadStack.length > 0) {
    docDefinition.header = () => ({ stack: letterheadStack, margin: [marginLeft, 12, marginRight, 0] })
  }
  if (template.pageNumbers) {
    docDefinition.footer = (currentPage: number, pageCount: number) => ({
      text: fontRuns(`—  ${currentPage} / ${pageCount}  —`, font, 'Roboto'),
      fontSize: 8, color: '#64748b', alignment: 'center',
      margin: [0, 2, 0, 0],
    })
  }

  const blob: Blob = await pm.createPdf(docDefinition).getBlob()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const filename = sanitizeFilename(mergeFilenamePattern(template.filenamePattern, row, ctx)) + '.pdf'
  return { filename, base64: uint8ToBase64(bytes), missing }
}

/** Plain merged HTML for on-screen preview (and browser-print fallback). */
export function renderLetterHtml(template: Template, row: Record<string, string>, letterhead: Letterhead) {
  const ctx = { language: template.language, companyName: letterhead.companyName }
  const { html, missing } = mergeTemplate(template.bodyHtml, row, ctx)
  return { html, missing }
}

export function todayFor(lang: LetterLanguage) { return todayString(lang) }
