import type { Template } from '@/types'
import { previewFont } from './letterFont'
import { sanitizeLetterHtml } from './letterHtml'

/** Render merged letter HTML into the hidden #print-area and invoke the browser print dialog.
 *  This path shapes Devanagari through the browser engine — zero font risk. */
export function printLetterHtml(innerHtml: string, template?: Template) {
  let area = document.getElementById('print-area')
  if (!area) {
    area = document.createElement('div')
    area.id = 'print-area'
    document.body.appendChild(area)
  } else {
    area.innerHTML = ''
  }
  const sheet = document.createElement('article')
  sheet.className = 'letter-sheet font-serif text-slate-900'
  sheet.style.padding = '0'
  if (template) sheet.style.fontFamily = previewFont(template) ?? ''
  sheet.innerHTML = sanitizeLetterHtml(innerHtml)
  area.appendChild(sheet)
  window.print()
}
