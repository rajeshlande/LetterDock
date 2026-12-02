import type { Letterhead } from '@/types'
import { escapeHtml } from './format'

// Render-only allowlist: imported backups can contain arbitrary HTML, while the
// editor only needs text formatting, headings, lists, tables and local images.
const TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'h1', 'h2', 'h3',
  'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'span', 'div', 'mark', 'pre', 'code', 'hr', 'img', 'a', 'sub', 'sup',
])
const DROP_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form',
  'input', 'button', 'textarea', 'select', 'template', 'link', 'meta', 'base',
  'video', 'audio', 'source', 'picture', 'canvas',
])
const SAFE_STYLES: Record<string, RegExp> = {
  'text-align': /^(left|right|center|justify)$/i,
  'font-size': /^(?:[8-9]|[1-6]\d|7[0-2])(?:\.\d{1,2})?px$/i,
  'font-family': /^(?:Arial|Georgia|Times New Roman|Verdana|Tahoma|Courier New|Noto Sans Devanagari|Tiro Devanagari Marathi|Tiro Devanagari Hindi|serif|sans-serif|monospace)$/i,
  'line-height': /^(?:1|1\.15|1\.2|1\.5|1\.75|2)$/,
  'font-weight': /^(normal|bold|[1-9]00)$/i,
  color: /^(?:#[0-9a-f]{3,4}(?:[0-9a-f]{2})?(?:[0-9a-f]{2})?|rgb\(\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*\))$/i,
  'background-color': /^(?:#[0-9a-f]{3,4}(?:[0-9a-f]{2})?(?:[0-9a-f]{2})?|rgb\(\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*,\s*(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\s*\))$/i,
  height: /^\d{1,3}px$/i,
  'max-width': /^\d{1,3}px$/i,
  'max-height': /^\d{1,3}px$/i,
  'object-fit': /^(contain|cover)$/i,
  'border-bottom': /^2px solid #[0-9a-f]{6}$/i,
  'padding-bottom': /^\d{1,2}px$/i,
  'margin-bottom': /^\d{1,2}px$/i,
  'letter-spacing': /^\d?(?:\.\d{1,2})?em$/i,
}

/** Only inline raster image data; never an external URL, SVG or an attribute escape. */
export function safeRasterDataUri(value: string): string | null {
  if (typeof value !== 'string' || value.length > 1024 * 1024) return null
  const match = /^data:image\/(png|jpeg|webp);base64,((?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?)$/.exec(value)
  if (!match || !match[2]) return null
  const mime = match[1]
  const encoded = match[2]
  if (encoded.length < 16) return null
  const prefix = atob(encoded.slice(0, 16))
  const bytes = Array.from(prefix, char => char.charCodeAt(0))
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const webp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  if ((mime === 'png' && !png) || (mime === 'jpeg' && !jpeg) || (mime === 'webp' && !webp)) return null
  return value
}

/** Rebuild nodes rather than copying markup/attributes from a backup. */
export function sanitizeLetterHtml(html: string): string {
  const source = document.createElement('template')
  source.innerHTML = html
  const output = document.createElement('div')

  const copy = (node: Node, parent: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent ?? ''))
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const old = node as Element
    const tag = old.localName.toLowerCase()
    if (old.namespaceURI !== 'http://www.w3.org/1999/xhtml' || DROP_CONTENT.has(tag)) return
    if (!TAGS.has(tag)) {
      // Preserve plain text in unsupported containers, never their attributes.
      old.childNodes.forEach(child => copy(child, parent))
      return
    }

    const clean = document.createElement(tag)
    if (tag === 'img') {
      const src = safeRasterDataUri(old.getAttribute('src') ?? '')
      if (!src) return
      clean.setAttribute('src', src)
      clean.setAttribute('alt', old.getAttribute('alt') ?? '')
      for (const name of ['width', 'height']) {
        const value = old.getAttribute(name)
        if (value && /^\d{1,3}$/.test(value)) clean.setAttribute(name, value)
      }
    } else {
      if (tag === 'a') {
        const href = (old.getAttribute('href') ?? '').trim()
        if (/^(?:https?:\/\/|mailto:|tel:)[^\s<>]*$/i.test(href)) clean.setAttribute('href', href)
      }
      if (tag === 'mark' && old.getAttribute('class') === 'ph-missing') clean.setAttribute('class', 'ph-missing')
      if (tag === 'th' || tag === 'td') {
        for (const name of ['colspan', 'rowspan']) {
          const value = old.getAttribute(name)
          if (value && /^(?:[1-9]|[1-4]\d|50)$/.test(value)) clean.setAttribute(name, value)
        }
      }
    }
    const styles = (old.getAttribute('style') ?? '').split(';').flatMap(rule => {
      const separator = rule.indexOf(':')
      if (separator < 0) return []
      const key = rule.slice(0, separator).trim().toLowerCase()
      const value = rule.slice(separator + 1).trim()
      return SAFE_STYLES[key]?.test(value) ? [`${key}:${value}`] : []
    })
    if (styles.length) clean.setAttribute('style', styles.join(';'))
    parent.appendChild(clean)
    if (tag !== 'img') old.childNodes.forEach(child => copy(child, clean))
  }

  source.content.childNodes.forEach(node => copy(node, output))
  return output.innerHTML
}

/** Construct letterhead HTML with escaped text and a validated local image. */
export function renderLetterheadHtml(letterhead: Letterhead, enabled: boolean): string {
  if (!enabled) return ''
  const alignment = ['left', 'center', 'right'].includes(letterhead.alignment) ? letterhead.alignment : 'left'
  const logo = safeRasterDataUri(letterhead.logoDataUri)
  const contact = [letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).join('   ·   ')
  return `<div style="border-bottom:2px solid #b8860b;padding-bottom:8px;margin-bottom:18px;text-align:${alignment}">
    ${logo ? `<img src="${logo}" alt="" style="height:46px;margin-bottom:4px"/>` : ''}
    ${letterhead.companyName ? `<div style="font-size:15px;font-weight:700;color:#182a45;letter-spacing:.02em">${escapeHtml(letterhead.companyName)}</div>` : ''}
    ${letterhead.address ? `<div style="font-size:9px;color:#475569">${escapeHtml(letterhead.address)}</div>` : ''}
    ${contact ? `<div style="font-size:9px;color:#475569">${escapeHtml(contact)}</div>` : ''}
  </div>`
}
