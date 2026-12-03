// The browser preview and PDF generator share these font assets. Keeping them as
// files (rather than embedding copies in CSS and JavaScript) lets the offline
// cache store each face only once.
import notoSerifRegular from '@/assets/fonts/NotoSerifDevanagari-Regular.ttf?url&no-inline'
import notoSerifBold from '@/assets/fonts/NotoSerifDevanagari-Bold.ttf?url&no-inline'
import notoSansRegular from '@/assets/fonts/NotoSansDevanagari-Regular.ttf?url&no-inline'
import notoSansSemiBold from '@/assets/fonts/NotoSansDevanagari-SemiBold.ttf?url&no-inline'
import notoSansBold from '@/assets/fonts/NotoSansDevanagari-Bold.ttf?url&no-inline'
import { uint8ToBase64 } from './format'

async function fontBase64(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load PDF font (${response.status})`)
  return uint8ToBase64(new Uint8Array(await response.arrayBuffer()))
}

export async function getDevanagariVfs(): Promise<Record<string, string>> {
  const [serifRegular, serifBold, sansRegular, sansSemiBold, sansBold] = await Promise.all([
    fontBase64(notoSerifRegular),
    fontBase64(notoSerifBold),
    fontBase64(notoSansRegular),
    fontBase64(notoSansSemiBold),
    fontBase64(notoSansBold),
  ])
  return {
    'NotoSerifDevanagari-Regular.ttf': serifRegular,
    'NotoSerifDevanagari-Bold.ttf': serifBold,
    'NotoSansDevanagari-Regular.ttf': sansRegular,
    'NotoSansDevanagari-SemiBold.ttf': sansSemiBold,
    'NotoSansDevanagari-Bold.ttf': sansBold,
  }
}
