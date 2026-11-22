import { useTranslation } from 'react-i18next'
import type { WhatsAppState } from '@/db'

export default function WhatsAppStatus({ state }: { state?: WhatsAppState | null }) {
  const { t } = useTranslation()
  if (!state) return null
  const colors = state === 'confirmed' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : state === 'not_sent' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-amber-50 text-amber-800 border-amber-200'
  return <span title={t('whatsapp.statusDisclaimer')} className={`chip border ${colors}`}>{t(`whatsapp.state.${state}`)}</span>
}
