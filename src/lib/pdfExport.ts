import type JSZip from 'jszip'
import { base64ToUint8, sanitizeFilename } from './format'

export interface PdfFileData {
  filename: string
  pdfBase64: string
}

/** Preserve every file in an archive, even when two records share a filename. */
export function addPdfToZip(zip: JSZip, pdf: PdfFileData, usedNames: Set<string>) {
  const stem = sanitizeFilename(pdf.filename.replace(/\.pdf$/i, ''))
  let filename = `${stem}.pdf`
  let suffix = 2
  while (usedNames.has(filename.toLowerCase())) {
    filename = `${stem} (${suffix++}).pdf`
  }
  usedNames.add(filename.toLowerCase())
  zip.file(filename, pdf.pdfBase64, { base64: true })
}

/** Merge stored PDFs page-for-page in input order and trigger one browser download. */
export async function downloadCombinedPdf(
  files: AsyncIterable<PdfFileData>,
  requestedFilename: string,
  onProgress?: (processed: number) => void,
): Promise<number> {
  const { PDFDocument } = await import('pdf-lib')
  const combined = await PDFDocument.create()
  let count = 0
  for await (const file of files) {
    const source = await PDFDocument.load(base64ToUint8(file.pdfBase64))
    const pages = await combined.copyPages(source, source.getPageIndices())
    for (const page of pages) combined.addPage(page)
    count++
    onProgress?.(count)
  }
  if (count === 0) throw new Error('No generated PDFs were available to combine.')

  const title = requestedFilename.replace(/\.pdf$/i, '')
  combined.setTitle(title)
  const bytes = await combined.save()
  const blob = new Blob([new Uint8Array(bytes).buffer as ArrayBuffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${sanitizeFilename(title)}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return count
}
