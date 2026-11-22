// Loaded only when a template selects Tiro; keeps the default Noto path small.
import hindiRegular from '@/assets/fonts/TiroDevanagariHindi-Regular.ttf?inline'
import hindiItalic from '@/assets/fonts/TiroDevanagariHindi-Italic.ttf?inline'
import marathiRegular from '@/assets/fonts/TiroDevanagariMarathi-Regular.ttf?inline'
import marathiItalic from '@/assets/fonts/TiroDevanagariMarathi-Italic.ttf?inline'

const base64 = (uri: string) => uri.slice(uri.indexOf(',') + 1)
export function getTiroVfs(): Record<string, string> {
  return {
    'TiroDevanagariHindi-Regular.ttf': base64(hindiRegular),
    'TiroDevanagariHindi-Italic.ttf': base64(hindiItalic),
    'TiroDevanagariMarathi-Regular.ttf': base64(marathiRegular),
    'TiroDevanagariMarathi-Italic.ttf': base64(marathiItalic),
  }
}
