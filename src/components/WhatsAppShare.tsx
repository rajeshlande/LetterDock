import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Loader2, Share2, X } from 'lucide-react'
import { getPdf, getWhatsAppState, setWhatsAppState } from '@/db'
import type { WhatsAppState } from '@/db'
import type { RecordRow, Template } from '@/types'
import { base64ToUint8, downloadBase64Pdf } from '@/lib/format'
import { columnValue, mergeWhatsAppMessage, normalizeWhatsAppPhone, whatsappChatUrl } from '@/lib/whatsapp'
import { useToasts } from '@/store'

export function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <circle cx="16" cy="16" r="15" fill="#25D366" />
    <path d="M16 6.5a9.3 9.3 0 0 0-8 14.1L6.6 26l5.5-1.4A9.3 9.3 0 1 0 16 6.5Z" fill="none" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M11.9 11.4c-.3-.7-.7-.7-1-.7-.3 0-.7.1-1 .5-.4.4-1.3 1.3-1.3 3.1 0 1.9 1.4 3.6 1.6 3.9.2.2 2.7 4.3 6.6 5.9 3.2 1.3 3.9 1 4.6.9.7-.2 2.2-1.1 2.5-2.2.3-1.1.3-2 .2-2.2-.1-.2-.4-.3-.8-.5l-2.2-1c-.4-.1-.6-.2-.8.2l-1 1.2c-.2.3-.4.3-.8.1-.4-.2-1.5-.6-2.8-1.8-1-1-1.7-2.1-1.9-2.5-.2-.3 0-.5.2-.7l.6-.7.4-.6c.1-.2.1-.5 0-.7l-1-2.4Z" fill="white" transform="translate(2.4 0) scale(.83)" />
  </svg>
}

interface Props {
  record: RecordRow
  template: Template
  companyName: string
  onClose: () => void
  onStatusChange?: (state: WhatsAppState) => void
}

export default function WhatsAppShare({ record, template, companyName, onClose, onStatusChange }: Props) {
  const { t } = useTranslation()
  const toast = useToasts(s => s.push)
  const initial = useMemo(() => mergeWhatsAppMessage(template, record.data, companyName), [template, record.data, companyName])
  const [message, setMessage] = useState(initial.text)
  const [phone, setPhone] = useState(() => columnValue(record.data, template.whatsappPhoneColumn))
  const [pdf, setPdf] = useState<{ filename: string; pdfBase64: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [sharing, setSharing] = useState(false)
  const [status, setStatus] = useState<WhatsAppState | null>(null)
  useEffect(() => { getWhatsAppState(record.id).then(setStatus).catch(console.error) }, [record.id])
  const updateStatus = async (state: WhatsAppState) => {
    try { await setWhatsAppState(record.id, state); setStatus(state); onStatusChange?.(state) }
    catch (err) { toast('error', String(err)) }
  }

  useEffect(() => {
    let active = true
    getPdf(record.id).then(result => { if (active) { setPdf(result); setLoading(false) } })
      .catch(err => { if (active) { toast('error', String(err)); setLoading(false) } })
    return () => { active = false }
  }, [record.id, toast])

  const normalized = normalizeWhatsAppPhone(phone)
  const invalidPhone = !!phone.trim() && !normalized
  const file = useMemo(() => pdf
    ? new File([base64ToUint8(pdf.pdfBase64).buffer as ArrayBuffer], pdf.filename, { type: 'application/pdf' })
    : null, [pdf])
  const canShareFile = (() => {
    if (!file || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false
    try { return navigator.canShare({ files: [file] }) } catch { return false }
  })()

  const shareFile = async () => {
    if (!file || !canShareFile) return
    setSharing(true)
    try {
      // The OS chooses the target app. WhatsApp may omit the text/caption on some devices.
      await navigator.share({ files: [file], text: message, title: pdf?.filename })
      await updateStatus('opened')
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) toast('error', t('whatsapp.shareFailed'))
    } finally { setSharing(false) }
  }

  const fallback = () => {
    if (!pdf || invalidPhone) return
    downloadBase64Pdf(pdf.filename, pdf.pdfBase64)
    const url = normalized ? whatsappChatUrl(normalized, message) : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`
    // This runs directly from the button click so pop-up blockers do not interfere.
    const win = window.open(url, '_blank')
    if (win) win.opener = null
    else window.location.assign(url)
    void updateStatus('opened')
  }

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="whatsapp-title" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="card w-full max-w-lg max-h-[min(90dvh,800px)] overflow-y-auto p-5 sm:p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3"><WhatsAppIcon size={32} /><div><h2 id="whatsapp-title" className="font-semibold text-lg text-slate-900">{t('whatsapp.title')}</h2><p className="text-xs text-slate-500">{record.filename ?? pdf?.filename}</p></div></div>
        <button className="btn-icon" aria-label={t('common.close')} onClick={onClose}><X size={18} /></button>
      </div>
      <p className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs leading-relaxed text-amber-900">{t('whatsapp.limitNote')}</p>
      {initial.missing.length > 0 && <p className="mt-3 text-xs text-red-700">{t('whatsapp.missingFields', { fields: initial.missing.join(', ') })}</p>}
      <div className="mt-4 space-y-3">
        <div><label className="label" htmlFor="wa-phone">{t('whatsapp.phone')} · {template.whatsappPhoneColumn}</label>
          <input id="wa-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder={t('whatsapp.phoneHint')} />
          {invalidPhone ? <p className="mt-1 text-xs text-red-600">{t('whatsapp.invalidPhone')}</p> : !phone.trim() ? <p className="mt-1 text-xs text-slate-500">{t('whatsapp.noPhone')}</p> : null}</div>
        <div><label className="label" htmlFor="wa-message">{t('whatsapp.message')}</label>
          <textarea id="wa-message" className="input min-h-[130px] whitespace-pre-wrap" value={message} onChange={e => setMessage(e.target.value)} rows={5} /></div>
      </div>
      <div className="mt-5 space-y-2">
        {canShareFile && <button className="btn-primary w-full justify-center !bg-[#16a34a] hover:!bg-[#15803d]" onClick={shareFile} disabled={sharing}>
          {sharing ? <Loader2 size={17} className="animate-spin" /> : <Share2 size={17} />}{t('whatsapp.shareFile')}
        </button>}
        <button className="btn-ghost w-full justify-center" onClick={fallback} disabled={!pdf || invalidPhone || sharing}>
          {loading ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} />}{t('whatsapp.fallback')}
        </button>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-700">{t('whatsapp.localStatus')}: {t(`whatsapp.state.${status ?? 'none'}`)}</p>
          <p className="mt-1 text-xs text-slate-500">{t('whatsapp.statusDisclaimer')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-ghost text-xs" onClick={() => updateStatus('confirmed')}>{t('whatsapp.markSent')}</button>
            <button className="btn-ghost text-xs" onClick={() => updateStatus('not_sent')}>{t('whatsapp.markNotSent')}</button>
          </div>
        </div>
        {!loading && !pdf && <p className="text-sm text-red-600">{t('whatsapp.noPdf')}</p>}
        <p className="text-xs leading-relaxed text-slate-500">{canShareFile ? t('whatsapp.shareCaveat') : t('whatsapp.manualAttach')}</p>
      </div>
    </div>
  </div>
}
