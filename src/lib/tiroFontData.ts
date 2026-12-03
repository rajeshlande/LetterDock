// Loaded only when a template selects Tiro; font files are shared with CSS and
// included once in the offline cache.
import hindiRegular from '@/assets/fonts/TiroDevanagariHindi-Regular.ttf?url&no-inline'
import hindiItalic from '@/assets/fonts/TiroDevanagariHindi-Italic.ttf?url&no-inline'
import marathiRegular from '@/assets/fonts/TiroDevanagariMarathi-Regular.ttf?url&no-inline'
import marathiItalic from '@/assets/fonts/TiroDevanagariMarathi-Italic.ttf?url&no-inline'
import { uint8ToBase64 } from './format'

async function fontBase64(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load PDF font (${response.status})`)
  return uint8ToBase64(new Uint8Array(await response.arrayBuffer()))
}

export async function getTiroVfs(): Promise<Record<string, string>> {
  const [hindiRegularData, hindiItalicData, marathiRegularData, marathiItalicData] = await Promise.all([
    fontBase64(hindiRegular),
    fontBase64(hindiItalic),
    fontBase64(marathiRegular),
    fontBase64(marathiItalic),
  ])
  return {
    'TiroDevanagariHindi-Regular.ttf': hindiRegularData,
    'TiroDevanagariHindi-Italic.ttf': hindiItalicData,
    'TiroDevanagariMarathi-Regular.ttf': marathiRegularData,
    'TiroDevanagariMarathi-Italic.ttf': marathiItalicData,
  }
}
