/**
 * Script segmentation for mixed Devanagari + Latin text.
 * Noto Devanagari fonts carry no Latin glyphs and Roboto carries no Devanagari,
 * so every text run must be assigned a font by script. Whitespace/punctuation
 * attaches to the current run; leading neutrals attach to the first run.
 */

const DEVA = /[\u0900-\u097F\uA8E0-\uA8FF]/
const NEUTRAL = /[\s\-–—_/:;,.!?()[\]{}'"“”‘’@#%&+*=|\\<>°•·…§]/

export interface ScriptRun { text: string; devanagari: boolean }

export function splitByScript(input: string): ScriptRun[] {
  const classify = (ch: string): 'd' | 'n' | 'l' => (DEVA.test(ch) ? 'd' : NEUTRAL.test(ch) ? 'n' : 'l')
  const segs: { cls: 'd' | 'l'; text: string }[] = []
  let cur: { cls: 'd' | 'l'; text: string } | null = null
  let pend = ''
  for (const ch of input) {
    const c = classify(ch)
    if (c === 'n') {
      if (cur) cur.text += ch
      else pend += ch
      continue
    }
    if (!cur) { cur = { cls: c, text: pend + ch }; pend = ''; continue }
    if (c === cur.cls) cur.text += ch
    else { segs.push(cur); cur = { cls: c, text: ch } }
  }
  if (cur) segs.push(cur)
  else if (pend) segs.push({ cls: 'l', text: pend })
  return segs.filter(s => s.text.length > 0).map(s => ({ text: s.text, devanagari: s.cls === 'd' }))
}

/** Rich-text runs with explicit per-run fonts (for pdfmake `text: [...]`). */
export function fontRuns(text: string, devanagariFont: string, latinFont = 'Roboto') {
  return splitByScript(text).map(r => ({ text: r.text, font: r.devanagari ? devanagariFont : latinFont }))
}

/**
 * Walk a pdfmake content tree (including nested text arrays, stacks, columns,
 * table bodies) and rewrite every string `text` into per-script font runs.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyFontFallback(node: any, devanagariFont: string, latinFont = 'Roboto'): any {
  if (Array.isArray(node)) return node.map(n => applyFontFallback(n, devanagariFont, latinFont))
  if (node && typeof node === 'object') {
    if (typeof node.text === 'string') {
      const { text, ...rest } = node
      return { ...rest, text: fontRuns(text, devanagariFont, latinFont) }
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out: any = {}
    for (const [k, v] of Object.entries(node)) out[k] = applyFontFallback(v, devanagariFont, latinFont)
    return out
  }
  return node
}
