import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import JSZip from 'jszip'
import {
  Sparkles, FileSpreadsheet, FileText, Download, Archive, Eye, Printer,
  RotateCw, CheckCircle2, XCircle, Clock, Loader2, X, ChevronRight,
} from 'lucide-react'
import {
  listBatches, listTemplates, listRecords, markRecord, savePdf, getPdf, getLetterhead, initDb, listSignatures,
} from '@/db'
import type { BatchWithStats, Letterhead, RecordRow, Template, Signature } from '@/types'
import { generateLetterPdf } from '@/lib/pdf'
import { mergeFilenamePattern, mergeTemplatePreview } from '@/lib/merge'
import { sanitizeFilename, downloadBase64Pdf } from '@/lib/format'
import { printLetterHtml } from '@/lib/print'
import { useToasts } from '@/store'
import LanguageChip from '@/components/LanguageChip'
import clsx from '@/components/clsx'
import { previewFont } from '@/lib/letterFont'
import WhatsAppShare, { WhatsAppIcon } from '@/components/WhatsAppShare'

type PreviewState = { record: RecordRow } | null

export default function Generate() {
  const { t } = useTranslation()
  const toast = useToasts(s => s.push)
  const location = useLocation()
  const state = (location.state ?? {}) as { batchId?: string; templateId?: string }

  const [batches, setBatches] = useState<BatchWithStats[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [letterhead, setLetterhead] = useState<Letterhead | null>(null)
  const [signatures, setSignatures] = useState<Signature[]>([])
  const [batchId, setBatchId] = useState<string>(state.batchId ?? '')
  const [templateId, setTemplateId] = useState<string>(state.templateId ?? '')
  const [records, setRecords] = useState<RecordRow[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [busyRow, setBusyRow] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewState>(null)
  const [shareRecord, setShareRecord] = useState<RecordRow | null>(null)

  useEffect(() => {
    initDb()
      .then(() => Promise.all([listBatches(), listTemplates(), getLetterhead(), listSignatures()]))
      .then(([b, tpl, lh, sigs]) => {
        setBatches(b); setTemplates(tpl); setLetterhead(lh); setSignatures(sigs)
        if (!batchId && b.length > 0) setBatchId(b[0].id)
        if (!templateId) {
          const def = tpl.find(x => x.isDefault) ?? tpl[0]
          if (def) setTemplateId(def.id)
        }
      })
      .catch(e => toast('error', String(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refresh = useCallback((bid: string) => {
    if (!bid) { setRecords([]); return }
    listRecords(bid).then(setRecords).catch(e => toast('error', String(e)))
  }, [toast])

  useEffect(() => { refresh(batchId) }, [batchId, refresh])

  const template = templates.find(x => x.id === templateId) ?? null
  const batch = batches.find(x => x.id === batchId) ?? null
  const ctx = useMemo(() => template
    ? { language: template.language, companyName: letterhead?.companyName ?? '' }
    : { language: 'en' as const, companyName: '' },
    [template, letterhead])

  const filenameFor = useCallback((rec: RecordRow) =>
    template ? sanitizeFilename(mergeFilenamePattern(template.filenamePattern, rec.data, ctx)) + '.pdf' : '',
    [template, ctx])

  const generateOne = useCallback(async (rec: RecordRow): Promise<boolean> => {
    if (!template || !letterhead) return false
    try {
      const out = await generateLetterPdf({ template, row: rec.data, letterhead })
      await savePdf(rec.id, out.filename, out.base64)
      await markRecord(rec.id, { status: 'generated', error: null, filename: out.filename, templateId: template.id, templateName: template.name })
      setRecords(rs => rs.map(r => r.id === rec.id ? { ...r, status: 'generated', filename: out.filename, generatedAt: new Date().toISOString(), error: null, templateId: template.id, templateName: template.name } : r))
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      await markRecord(rec.id, { status: 'failed', error: msg, filename: null })
      setRecords(rs => rs.map(r => r.id === rec.id ? { ...r, status: 'failed', error: msg } : r))
      return false
    }
  }, [template, letterhead])

  const generateAll = async () => {
    const list = [...records]
    if (list.length === 0) return
    setProgress({ done: 0, total: list.length })
    let ok = 0
    for (let i = 0; i < list.length; i++) {
      const success = await generateOne(list[i])
      if (success) ok++
      setProgress({ done: i + 1, total: list.length })
    }
    setProgress(null)
    toast(ok === list.length ? 'success' : 'info', t('generate.doneToast', { count: ok }))
    // refresh batch stats
    listBatches().then(setBatches).catch(console.error)
  }

  const downloadRec = async (rec: RecordRow) => {
    setBusyRow(rec.id)
    try {
      const pdf = await getPdf(rec.id)
      if (pdf && rec.templateId === template?.id) downloadBase64Pdf(pdf.filename, pdf.pdfBase64)
      else if (await generateOne(rec)) {
        const fresh = await getPdf(rec.id)
        if (fresh) downloadBase64Pdf(fresh.filename, fresh.pdfBase64)
      }
    } finally { setBusyRow(null) }
  }

  const downloadZip = async () => {
    const generated = records.filter(r => r.status === 'generated')
    if (generated.length === 0) return
    setBusyRow('__zip__')
    try {
      const zip = new JSZip()
      for (const rec of generated) {
        const pdf = await getPdf(rec.id)
        if (pdf) zip.file(pdf.filename, pdf.pdfBase64, { base64: true })
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'letters.zip'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } finally { setBusyRow(null) }
  }

  const statusChip = (s: RecordRow['status']) => s === 'generated'
    ? <span className="chip bg-emerald-100 text-emerald-800 border border-emerald-200"><CheckCircle2 size={11} /> {t('common.status.generated')}</span>
    : s === 'failed'
      ? <span className="chip bg-red-100 text-red-700 border border-red-200"><XCircle size={11} /> {t('common.status.failed')}</span>
      : <span className="chip bg-amber-100 text-amber-800 border border-amber-200"><Clock size={11} /> {t('common.status.pending')}</span>

  const doneCount = records.filter(r => r.status === 'generated').length
  const primaryOf = (rec: RecordRow) => Object.values(rec.data)[0] || `${t('generate.row')} ${rec.rowNumber}`
  const secondaryOf = (rec: RecordRow) => {
    const vals = Object.values(rec.data)
    return vals.slice(1, 3).filter(Boolean).join(' · ')
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-.035em] text-brand-950 flex items-center gap-2"><Sparkles className="text-gold-500" /> {t('generate.title')}</h1>
        <p className="mt-1 text-sm text-slate-600">{t('generate.subtitle')}</p>
      </div>

      <div className="space-y-5">
        {/* ===== Left rail: batch + template pickers ===== */}
        <div className="grid md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_260px] gap-4 items-start">
          <section className="card p-4">
            <div className="label">{t('generate.selectBatch')}</div>
            {batches.length === 0 ? (
              <div className="text-sm text-slate-500 py-3">{t('generate.noBatches')} <Link className="text-brand-700 font-semibold underline" to="/upload">{t('generate.goUpload')}</Link></div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {batches.map(b => (
                  <button key={b.id} onClick={() => setBatchId(b.id)}
                    className={clsx(
                      'w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
                      b.id === batchId ? 'border-brand-700 bg-brand-50 ring-2 ring-brand-200' : 'border-slate-200 hover:border-brand-300 bg-white',
                    )}>
                    <FileSpreadsheet size={18} className="text-emerald-600 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-slate-800 truncate">{b.filename}</span>
                      <span className="block text-[10.5px] text-slate-500">{b.rowCount} {t('common.rows')} · {b.generatedCount} ✓</span>
                    </span>
                    <ChevronRight size={15} className={clsx('shrink-0 transition-transform', b.id === batchId && 'translate-x-0.5 text-brand-700')} />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card p-4">
            <div className="label">{t('generate.selectTemplate')}</div>
            {templates.length === 0 ? (
              <div className="text-sm text-slate-500 py-3">{t('generate.noTemplates')} <Link className="text-brand-700 font-semibold underline" to="/templates">{t('nav.templates')}</Link></div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {templates.map(tpl => (
                  <button key={tpl.id} onClick={() => setTemplateId(tpl.id)}
                    className={clsx(
                      'w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
                      tpl.id === templateId ? 'border-brand-700 bg-brand-50 ring-2 ring-brand-200' : 'border-slate-200 hover:border-brand-300 bg-white',
                    )}>
                    <FileText size={18} className="text-brand-700 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-slate-800 truncate">{tpl.name}</span>
                      <span className="block mt-0.5"><LanguageChip language={tpl.language} /></span>
                    </span>
                    <ChevronRight size={15} className={clsx('shrink-0', tpl.id === templateId && 'text-brand-700')} />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Action panel */}
          <div className="card p-4 bg-[#f2f0ff] !border-[#e8e3ff] text-[#2d2b47]">
            <div className="text-[10px] uppercase tracking-[0.13em] text-brand-600 font-bold">{doneCount}/{records.length}</div>
            <div className="mt-1 text-sm font-semibold text-[#414259]">{batch?.filename ?? '—'}</div>
            <button className="btn-gold w-full justify-center mt-3 text-sm py-2.5" onClick={generateAll} disabled={!batch || !template || records.length === 0 || progress !== null}>
              {progress
                ? <><Loader2 size={16} className="animate-spin" /> {t('generate.generating', { done: progress.done, total: progress.total })}</>
                : <><Sparkles size={16} /> {t('generate.generateAll', { count: records.length })}</>}
            </button>
            {progress && (
              <div className="mt-2 h-2 w-full rounded-full bg-brand-100 overflow-hidden">
                <div className="h-full bg-brand-500 transition-all duration-200" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            )}
            <button className="btn-ghost w-full justify-center mt-2 text-xs" onClick={downloadZip} disabled={doneCount === 0 || busyRow === '__zip__'}>
              {busyRow === '__zip__' ? <Loader2 size={15} className="animate-spin" /> : <Archive size={15} />} {t('generate.zipAll')}
            </button>
          </div>
        </div>

        {/* ===== Records table ===== */}
        <div className="min-w-0">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 bg-slate-50">
              <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500">{t('generate.records')}</div>
              <div className="text-[11px] text-slate-500">{records.length} {t('common.rows')}</div>
            </div>
            {records.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">{t('generate.selectPrompt')}</div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#ececf3]">
                  {records.map(rec => <article key={rec.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-800 truncate">{primaryOf(rec)}</div>
                        <div className="text-[11px] text-slate-500 truncate">#{rec.rowNumber} · {secondaryOf(rec)}</div>
                      </div>
                      <div className="shrink-0">{statusChip(rec.status)}</div>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate" title={rec.filename ?? filenameFor(rec)}>{rec.filename ?? filenameFor(rec)}</div>
                    {rec.status === 'failed' && rec.error && <p className="text-[11px] text-red-600">{rec.error}</p>}
                    <div className="grid grid-cols-3 gap-2">
                      <button className="btn-ghost !px-1.5 !py-2.5 justify-center text-[11px]" onClick={() => setPreview({ record: rec })}><Eye size={15} className="shrink-0" />{t('generate.preview')}</button>
                      <button className="btn-ghost !px-1.5 !py-2.5 justify-center text-[11px]" disabled={busyRow === rec.id} onClick={() => downloadRec(rec)}>{busyRow === rec.id ? <Loader2 size={15} className="animate-spin shrink-0" /> : <Download size={15} className="shrink-0" />}{t('common.download')}</button>
                      <button className="btn-ghost !px-1.5 !py-2.5 justify-center text-[11px]" disabled={busyRow === rec.id} onClick={async () => { setBusyRow(rec.id); await generateOne(rec); setBusyRow(null) }}><RotateCw size={15} className="shrink-0" />{t('generate.regenerate')}</button>
                    </div>
                    {rec.status === 'generated' && rec.templateId && templates.some(x => x.id === rec.templateId) && <button className="btn-ghost w-full justify-center text-xs" onClick={() => setShareRecord(rec)}><WhatsAppIcon size={17} />{t('whatsapp.action')}</button>}
                  </article>)}
                </div>
                <div className="hidden md:block overflow-auto max-h-[62vh]">
                <table className="min-w-full">
                  <thead className="sticky top-0 bg-white z-10"><tr>
                    <th className="th w-10">#</th><th className="th">{t('generate.record')}</th><th className="th hidden md:table-cell">{t('generate.file')}</th><th className="th">{t('generate.statusLabel')}</th><th className="th w-28">{t('generate.actions')}</th>
                  </tr></thead>
                  <tbody>
                    {records.map(rec => (
                      <tr key={rec.id} className="bg-white hover:bg-brand-50/40">
                        <td className="td font-mono text-[11px] text-slate-500">{rec.rowNumber}</td>
                        <td className="td">
                          <div className="text-[13px] font-semibold text-slate-800 max-w-[180px] truncate">{primaryOf(rec)}</div>
                          <div className="text-[10.5px] text-slate-500 max-w-[180px] truncate">{secondaryOf(rec)}</div>
                          {rec.status === 'failed' && rec.error && <div className="text-[10px] text-red-600 max-w-[220px] truncate" title={rec.error}>{rec.error}</div>}
                        </td>
                        <td className="td hidden md:table-cell"><span className="font-mono text-[10.5px] text-slate-600 max-w-[170px] block truncate" title={rec.filename ?? filenameFor(rec)}>{rec.filename ?? filenameFor(rec)}</span></td>
                        <td className="td">{statusChip(rec.status)}</td>
                        <td className="td">
                          <div className="flex items-center gap-0.5">
                            <button className="btn-icon" title={t('generate.preview')} onClick={() => setPreview({ record: rec })}><Eye size={16} /></button>
                            <button className="btn-icon" title={t('common.download')} disabled={busyRow === rec.id} onClick={() => downloadRec(rec)}>
                              {busyRow === rec.id ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                            </button>
                            {rec.status === 'generated' && rec.templateId && templates.some(x => x.id === rec.templateId) && <button className="btn-icon" title={t('whatsapp.action')} aria-label={t('whatsapp.action')} onClick={() => setShareRecord(rec)}><WhatsAppIcon size={18} /></button>}
                            <button className="btn-icon" title={t('generate.regenerate')} onClick={async () => { setBusyRow(rec.id); await generateOne(rec); setBusyRow(null) }}><RotateCw size={16} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {shareRecord && templates.find(x => x.id === shareRecord.templateId) && <WhatsAppShare key={shareRecord.id} record={shareRecord} template={templates.find(x => x.id === shareRecord.templateId)!} companyName={letterhead?.companyName ?? ''} onClose={() => setShareRecord(null)} />}
      {/* ===== Preview modal ===== */}
      {preview && template && letterhead && (
        <PreviewModal
          record={preview.record}
          template={template}
          letterhead={letterhead}
          signatures={signatures}
          onClose={() => setPreview(null)}
          onDownload={() => downloadRec(preview.record)}
        />
      )}
    </div>
  )
}

function PreviewModal({ record, template, letterhead, signatures, onClose, onDownload }: {
  record: RecordRow
  template: Template
  letterhead: Letterhead
  signatures: Signature[]
  onClose: () => void
  onDownload: () => void
}) {
  const { t } = useTranslation()
  const ctx = { language: template.language, companyName: letterhead.companyName, signatures }
  const { html } = mergeTemplatePreview(template.bodyHtml, record.data, ctx)
  const contact = [letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).join('   ·   ')

  const letterheadHtml = template.showLetterhead ? `
    <div style="border-bottom:2px solid #b8860b;padding-bottom:8px;margin-bottom:18px;text-align:${letterhead.alignment}">
      ${letterhead.logoDataUri ? `<img src="${letterhead.logoDataUri}" alt="" style="height:46px;margin-bottom:4px"/>` : ''}
      ${letterhead.companyName ? `<div style="font-size:15px;font-weight:700;color:#182a45;letter-spacing:.02em">${letterhead.companyName}</div>` : ''}
      ${letterhead.address ? `<div style="font-size:9px;color:#475569">${letterhead.address}</div>` : ''}
      ${contact ? `<div style="font-size:9px;color:#475569">${contact}</div>` : ''}
    </div>` : ''

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 backdrop-blur-sm p-3 sm:p-6" role="dialog" aria-modal="true">
      <div className="ml-auto flex items-center gap-2 mb-2">
        <button className="btn bg-white/10 text-white border border-white/20 hover:bg-white/20 text-xs" onClick={() => printLetterHtml(letterheadHtml + html, template)}><Printer size={14} /> {t('history.print')}</button>
        <button className="btn bg-gold-500 text-brand-950 hover:bg-gold-400 text-xs" onClick={onDownload}><Download size={14} /> {t('common.download')}</button>
        <button className="btn bg-white/10 text-white border border-white/20 hover:bg-white/20" onClick={onClose} aria-label={t('common.close')}><X size={16} /></button>
      </div>
      <div className="flex-1 overflow-auto rounded-xl bg-slate-200 p-4 sm:p-6">
        <div className="letter-sheet bg-white shadow-2xl mx-auto px-[18mm] py-[14mm] font-serif text-[12px] leading-6 text-slate-900" style={{ fontFamily: previewFont(template) }}
          dangerouslySetInnerHTML={{ __html: letterheadHtml + html }} />
      </div>
    </div>
  )
}
