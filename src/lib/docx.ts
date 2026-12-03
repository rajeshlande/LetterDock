import type { Letterhead, Template } from '@/types'
import { sanitizeFilename } from './format'
import { safeRasterDataUri, sanitizeLetterHtml } from './letterHtml'
import { todayString } from './merge'

export const MAX_DOCX_TEMPLATE_BYTES = 20 * 1024 * 1024
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export function validateDocxTemplate(file: File): void {
  if (!file.name.toLowerCase().endsWith('.docx') || file.size === 0 || file.size > MAX_DOCX_TEMPLATE_BYTES) {
    throw new Error('Choose a non-empty DOCX template under 20 MB.')
  }
}

async function openDocxTemplate(data: ArrayBuffer) {
  const [{ default: Docxtemplater }, { default: PizZip }, archivePolicy] = await Promise.all([
    import('docxtemplater'), import('pizzip'), import('./spreadsheetArchive'),
  ])
  if (data.byteLength === 0 || data.byteLength > MAX_DOCX_TEMPLATE_BYTES) throw new Error('DOCX template is empty or too large.')
  try {
    archivePolicy.validateSpreadsheetArchive(data)
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === archivePolicy.SPREADSHEET_ARCHIVE_TOO_LARGE) throw new Error('Word template expands beyond the 64 MiB processing limit.')
    if (reason === archivePolicy.SPREADSHEET_ARCHIVE_TOO_COMPLEX) throw new Error('Word template ZIP is invalid or contains too many parts.')
    throw error
  }
  let zip: InstanceType<typeof PizZip>
  try { zip = new PizZip(new Uint8Array(data)) }
  catch { throw new Error('Word template is not a readable DOCX ZIP package.') }
  const contentTypes = zip.file('[Content_Types].xml')?.asText() ?? ''
  const documentXml = zip.file('word/document.xml')?.asText() ?? ''
  if (!contentTypes.includes('wordprocessingml.document.main+xml') || !documentXml ||
      Object.keys(zip.files).some(name => name.toLowerCase().endsWith('vbaproject.bin'))) {
    throw new Error('This is not a supported, macro-free DOCX template.')
  }
  return { Docxtemplater, zip }
}

/** Validate ZIP/XML structure and placeholder syntax before the user starts a batch. */
export async function inspectDocxTemplate(data: ArrayBuffer): Promise<void> {
  const { Docxtemplater, zip } = await openDocxTemplate(data)
  try {
    const doc = new Docxtemplater(zip, {
      delimiters: { start: '{{', end: '}}' }, paragraphLoop: true, linebreaks: true,
      nullGetter: () => '', parser: () => ({ get: () => '' }),
    })
    doc.render({})
  } catch {
    throw new Error('Word template could not be parsed. Check its merge fields use matching {{double braces}}.')
  }
}

/** Fill a local Word template. The custom parser treats tags as literal column names; no expressions are evaluated. */
export async function fillDocxTemplate(
  data: ArrayBuffer,
  row: Record<string, string>,
  template: Template,
  letterhead: Letterhead,
): Promise<Uint8Array> {
  const { Docxtemplater, zip } = await openDocxTemplate(data)
  const lookup = (tag: string): string => {
    const key = tag.trim()
    if (key.toLowerCase() === 'today') return todayString(template.language)
    if (key.toLowerCase() === 'company_name') return letterhead.companyName
    const found = Object.keys(row).find(name => name.toLowerCase() === key.toLowerCase())
    return found ? row[found] : ''
  }
  const doc = new Docxtemplater(zip, {
    delimiters: { start: '{{', end: '}}' },
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '',
    parser: (tag: string) => ({ get: () => lookup(tag) }),
  })
  doc.render({})
  return doc.getZip().generate({ type: 'uint8array', compression: 'DEFLATE' }) as Uint8Array
}

function cssColor(value: string | null): string | undefined {
  if (!value) return undefined
  const hex = value.match(/^#([\da-f]{6})$/i)?.[1]
  if (hex) return hex.toUpperCase()
  const rgb = value.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i)
  return rgb ? rgb.slice(1).map(n => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase() : undefined
}

function mergedRunStyle(parent: Record<string, unknown>, element: Element): Record<string, unknown> {
  const next = { ...parent }
  const tag = element.localName.toLowerCase()
  if (tag === 'strong' || tag === 'b') next.bold = true
  if (tag === 'em' || tag === 'i') next.italics = true
  if (tag === 'u') next.underline = { type: 'single' }
  if (tag === 's' || tag === 'strike') next.strike = true
  if (tag === 'sub') next.subScript = true
  if (tag === 'sup') next.superScript = true
  const style = (element as HTMLElement).style
  const color = cssColor(style.color)
  if (color) next.color = color
  const background = cssColor(style.backgroundColor)
  if (background) next.shading = { fill: background, color: 'auto', type: 'clear' }
  const size = style.fontSize.match(/^(\d+(?:\.\d+)?)px$/)?.[1]
  if (size) next.size = Math.max(8, Math.min(72, Math.round(Number(size) * 1.5)))
  const family = style.fontFamily.replace(/["']/g, '').split(',')[0].trim()
  if (family && /^[\w -]{1,80}$/.test(family)) next.font = family
  return next
}

async function imageRun(element: HTMLImageElement, docx: typeof import('docx'), maxWidth = 480, maxHeight = 360): Promise<unknown | null> {
  const src = safeRasterDataUri(element.getAttribute('src') ?? '')
  if (!src) return null
  try {
    const response = await fetch(src)
    let bytes = new Uint8Array(await response.arrayBuffer())
    let type: 'png' | 'jpg' = src.startsWith('data:image/jpeg;') ? 'jpg' : 'png'
    const blob = new Blob([bytes], { type: src.startsWith('data:image/webp;') ? 'image/webp' : type === 'jpg' ? 'image/jpeg' : 'image/png' })
    const bitmap = await createImageBitmap(blob)
    const imageWidth = bitmap.width
    const imageHeight = bitmap.height
    const scale = Math.min(1, maxWidth / imageWidth, maxHeight / imageHeight)
    if (src.startsWith('data:image/webp;')) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('image conversion failed')), 'image/png'))
      bytes = new Uint8Array(await png.arrayBuffer())
      type = 'png'
    }
    bitmap.close()
    return new docx.ImageRun({ data: bytes, type, transformation: { width: Math.max(1, Math.round(imageWidth * scale)), height: Math.max(1, Math.round(imageHeight * scale)) }, altText: { description: element.alt.slice(0, 200) } })
  } catch {
    return null
  }
}

async function inlineRuns(nodes: NodeListOf<ChildNode> | ChildNode[], docx: typeof import('docx'), style: Record<string, unknown> = {}): Promise<unknown[]> {
  const runs: unknown[] = []
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent) runs.push(new docx.TextRun({ text: node.textContent, ...style }))
      continue
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const element = node as HTMLElement
    if (element.localName === 'img') {
      const image = await imageRun(element as HTMLImageElement, docx)
      if (image) runs.push(image)
      continue
    }
    if (element.localName === 'br') {
      runs.push(new docx.TextRun({ text: '', break: 1, ...style }))
      continue
    }
    runs.push(...await inlineRuns(Array.from(element.childNodes), docx, mergedRunStyle(style, element)))
  }
  return runs
}

function paragraphAlignment(element: Element, docx: typeof import('docx')) {
  const value = (element as HTMLElement).style.textAlign
  if (value === 'center') return docx.AlignmentType.CENTER
  if (value === 'right') return docx.AlignmentType.RIGHT
  if (value === 'justify') return docx.AlignmentType.JUSTIFIED
  return docx.AlignmentType.LEFT
}

async function htmlBlocks(root: Element, docx: typeof import('docx'), widths: number[]): Promise<unknown[]> {
  const blocks: unknown[] = []
  const addList = async (list: Element, depth = 0) => {
    const ordered = list.localName === 'ol'
    for (const item of Array.from(list.children).filter(child => child.localName === 'li')) {
      const runs = await inlineRuns(Array.from(item.childNodes).filter(child => !(child.nodeType === Node.ELEMENT_NODE && ['ul', 'ol'].includes((child as Element).localName))), docx)
      blocks.push(new docx.Paragraph({ children: runs.length ? runs as never[] : [new docx.TextRun('')], numbering: { reference: ordered ? 'letterdock-numbers' : 'letterdock-bullets', level: Math.min(depth, 2) } }))
      for (const child of Array.from(item.children).filter(child => ['ul', 'ol'].includes(child.localName))) await addList(child, depth + 1)
    }
  }
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent?.trim()) blocks.push(new docx.Paragraph(node.textContent.trim()))
      continue
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const element = node as HTMLElement
    const tag = element.localName
    if (tag === 'img') {
      const image = await imageRun(element as HTMLImageElement, docx)
      if (image) blocks.push(new docx.Paragraph({ children: [image as never] }))
      continue
    }
    if (tag === 'ul' || tag === 'ol') { await addList(element); continue }
    if (tag === 'table') {
      const sourceRows = Array.from(element.querySelectorAll(':scope > thead > tr, :scope > tbody > tr, :scope > tr'))
      const columnCount = Math.max(1, ...sourceRows.map(row => row.children.length))
      const cellWidths = Array.from({ length: columnCount }, (_, index) => Math.floor(widths.reduce((sum, n) => sum + n, 0) / columnCount) + (index < widths.reduce((sum, n) => sum + n, 0) % columnCount ? 1 : 0))
      const rows = []
      for (const row of sourceRows) {
        const cells = []
        for (let i = 0; i < columnCount; i++) {
          const cell = row.children[i]
          const children = cell ? await inlineRuns(Array.from(cell.childNodes), docx) : []
          cells.push(new docx.TableCell({
            width: { size: cellWidths[i], type: docx.WidthType.DXA },
            children: [new docx.Paragraph({ children: children.length ? children as never[] : [new docx.TextRun('')] })],
          }))
        }
        rows.push(new docx.TableRow({ children: cells }))
      }
      if (rows.length) blocks.push(new docx.Table({
        rows, columnWidths: cellWidths,
        width: { size: cellWidths.reduce((sum, n) => sum + n, 0), type: docx.WidthType.DXA },
      }))
      continue
    }
    if (tag === 'hr') {
      blocks.push(new docx.Paragraph({ border: { bottom: { color: 'B8860B', space: 1, style: docx.BorderStyle.SINGLE, size: 8 } } }))
      continue
    }
    if (['p', 'h1', 'h2', 'h3', 'blockquote', 'pre', 'div'].includes(tag)) {
      const children = await inlineRuns(Array.from(element.childNodes), docx)
      const options: Record<string, unknown> = { children: children.length ? children : [new docx.TextRun('')], alignment: paragraphAlignment(element, docx) }
      if (tag === 'h1') options.heading = docx.HeadingLevel.HEADING_1
      if (tag === 'h2') options.heading = docx.HeadingLevel.HEADING_2
      if (tag === 'h3') options.heading = docx.HeadingLevel.HEADING_3
      if (tag === 'blockquote') options.indent = { left: 480 }
      if (tag === 'pre') options.shading = { fill: 'F1F5F9', color: 'auto', type: 'clear' }
      blocks.push(new docx.Paragraph(options as never))
      continue
    }
    blocks.push(...await htmlBlocks(element, docx, widths))
  }
  return blocks
}

export async function exportTemplateAsDocx(html: string, template: Template, letterhead: Letterhead | null): Promise<{ blob: Blob; filename: string }> {
  const docx = await import('docx')
  const safeHtml = sanitizeLetterHtml(html)
  const parsed = new DOMParser().parseFromString(safeHtml, 'text/html')
  const pageWidth = template.pageSize === 'A4' ? 11906 : 12240
  const pageHeight = template.pageSize === 'A4' ? 16838 : 15840
  const toDxa = (mm: number) => Math.round(mm * 1440 / 25.4)
  const usableWidth = Math.max(1440, pageWidth - toDxa(template.marginLeft) - toDxa(template.marginRight))
  const widths = [usableWidth]
  const children = await htmlBlocks(parsed.body, docx, widths)
  const headerLines: InstanceType<typeof docx.Paragraph>[] = []
  if (template.showLetterhead && letterhead) {
    const align = letterhead.alignment === 'center' ? docx.AlignmentType.CENTER : letterhead.alignment === 'right' ? docx.AlignmentType.RIGHT : docx.AlignmentType.LEFT
    const line = [letterhead.companyName, letterhead.address, [letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')
    const logoElement = document.createElement('img')
    logoElement.src = safeRasterDataUri(letterhead.logoDataUri) ?? ''
    const logo = logoElement.src ? await imageRun(logoElement, docx, 144, 72) : null
    if (logo) headerLines.push(new docx.Paragraph({ children: [logo as never], alignment: align, spacing: { after: 60 } }))
    if (line) headerLines.push(new docx.Paragraph({ text: line, alignment: align, border: { bottom: { color: 'B8860B', space: 4, style: docx.BorderStyle.SINGLE, size: 12 } } }))
  }
  const documentFont = template.language === 'en' ? 'Arial' : template.fontFamily === 'tiro'
    ? template.language === 'mr' ? 'Tiro Devanagari Marathi' : 'Tiro Devanagari Hindi'
    : 'Noto Serif Devanagari'
  const doc = new docx.Document({
    title: template.name,
    numbering: { config: [
      { reference: 'letterdock-bullets', levels: [0, 1, 2].map(level => ({ level, format: docx.LevelFormat.BULLET, text: ['•', '–', '◦'][level], alignment: docx.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 + level * 360, hanging: 360 } } } })) },
      { reference: 'letterdock-numbers', levels: [0, 1, 2].map(level => ({ level, format: docx.LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: docx.AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 + level * 360, hanging: 360 } } } })) },
    ] },
    styles: { default: { document: { run: { font: documentFont, size: 23 }, paragraph: { spacing: { after: 160 } } },
      heading1: { run: { font: documentFont, size: 32, bold: true }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } },
      heading2: { run: { font: documentFont, size: 28, bold: true }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true } },
      heading3: { run: { font: documentFont, size: 24, bold: true }, paragraph: { spacing: { before: 160, after: 80 }, keepNext: true } },
    } },
    sections: [{
      properties: { page: { size: { width: pageWidth, height: pageHeight }, margin: { top: toDxa(template.marginTop), right: toDxa(template.marginRight), bottom: toDxa(template.marginBottom), left: toDxa(template.marginLeft) } } },
      children: [...headerLines, ...children] as never[],
      footers: template.pageNumbers ? { default: new docx.Footer({ children: [new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, children: [new docx.TextRun({ children: [docx.PageNumber.CURRENT, ' / ', docx.PageNumber.TOTAL_PAGES] })] })] }) } : undefined,
    }],
  })
  const buffer = await docx.Packer.toBlob(doc)
  return { blob: buffer, filename: `${sanitizeFilename(template.name)}.docx` }
}

export { DOCX_MIME }
