import type { LetterLanguage } from '@/types'

const LABEL: Record<LetterLanguage, string> = { en: 'EN · English', mr: 'MR · मराठी', hi: 'HI · हिन्दी' }
const cls: Record<LetterLanguage, string> = { en: 'chip-en', mr: 'chip-mr', hi: 'chip-hi' }

export default function LanguageChip({ language }: { language: LetterLanguage }) {
  return <span className={cls[language]}>{LABEL[language]}</span>
}
