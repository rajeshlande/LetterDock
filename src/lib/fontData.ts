// Loaded lazily on first PDF generation so the ~1MB of font data
// doesn't weigh down the initial app bundle.
import notoSerifRegular from '@/assets/fonts/NotoSerifDevanagari-Regular.ttf?inline'
import notoSerifBold from '@/assets/fonts/NotoSerifDevanagari-Bold.ttf?inline'
import notoSansRegular from '@/assets/fonts/NotoSansDevanagari-Regular.ttf?inline'
import notoSansSemiBold from '@/assets/fonts/NotoSansDevanagari-SemiBold.ttf?inline'
import notoSansBold from '@/assets/fonts/NotoSansDevanagari-Bold.ttf?inline'

const stripPrefix = (dataUri: string) => dataUri.slice(dataUri.indexOf(',') + 1)

export function getDevanagariVfs(): Record<string, string> {
  return {
    'NotoSerifDevanagari-Regular.ttf': stripPrefix(notoSerifRegular),
    'NotoSerifDevanagari-Bold.ttf': stripPrefix(notoSerifBold),
    'NotoSansDevanagari-Regular.ttf': stripPrefix(notoSansRegular),
    'NotoSansDevanagari-SemiBold.ttf': stripPrefix(notoSansSemiBold),
    'NotoSansDevanagari-Bold.ttf': stripPrefix(notoSansBold),
  }
}
