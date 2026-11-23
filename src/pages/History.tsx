import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import JSZip from 'jszip'
import {
  History as HistoryIcon, Search, Download, Archive, RotateCw, Trash2, ChevronDown,
  CheckCircle2, XCircle, Clock, Loader2, Printer, FileText,
} from 'lucide-react'
import {
  listHistory, listBatches, getPdf, getTemplate, getLetterhead, markRecord, savePdf, deleteBatch, initDb, listTemplates, listSignatures,
} from '@/db'
import { generateLetterPdf } from '@/lib/pdf'
import { downloadBase64Pdf, formatWhen } from '@/lib/format'
import { addPdfToZip, downloadCombinedPdf } from '@/lib/pdfExport'
import { printLetterHtml } from '@/lib/print'
import { renderLetterheadHtml } from '@/lib/letterHtml'
import { mergeTemplatePreview } from '@/lib/merge'
import type { BatchWithStats, HistoryItem, RecordStatus } from '@/types'
import { useToasts } from '@/store'
import i18n from '@/i18n'
import WhatsAppShare, { WhatsAppIcon } from '@/components/WhatsAppShare'
import type { Template } from '@/types'
import WhatsAppStatus from '@/components/WhatsAppStatus'

export default function History() {
  const { t } = useTranslation()
  const location = useLocation()
  const toast = useToasts(s => s.push)
  const [items, setItems] = useState<HistoryItem[]>([])
  const [batches, setBatches] = useState<BatchWithStats[]>([])
  const [batchFilter, setBatchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | RecordStatus>('all')
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') ?? '')
  useEffect(() => { setQuery(new URLSearchParams(location.search).get('q') ?? '') }, [location.search])
  const [busy, setBusy] = useState<string | null>(null)
  const [combinedProgress, setCombinedProgress] = useState<{ done: number; total: number } | null>(null)
  const [share, setShare] = useState<{ record: HistoryItem; template: Template; companyName: string } | null>(null)
  const [shareBusy, setShareBusy] = useState<string | null>(null)
  const openShare = async (item: HistoryItem) => {
    if (!item.templateId || !item.hasPdf) return
    setShareBusy(item.id)
    try {
      const template = await getTemplate(item.templateId)
      if (!template) { toast('error', t('whatsapp.templateMissing')); return }
      const letterhead = await getLetterhead()
      setShare({ record: item, template, companyName: letterhead.companyName })
    } catch (e) { toast('error', String(e)) } finally { setShareBusy(null) }
  }

  const refresh = useCallback(() => {
    listHistory().then(setItems).catch(e => toast('error', String(e)))
    listBatches().then(setBatches).catch(console.error)
  }, [toast])

  useEffect(() => { initDb().then(refresh) }, [refresh])

  const filtered = useMemo(() => items.filter(i => {
    if (batchFilter !== 'all' && i.batchId !== batchFilter) return false
    if (statusFilter !== 'all' && i.status !== statusFilter) return false
    if (query) {
      const hay = [i.filename ?? '', ...Object.values(i.data), i.batchFilename, i.templateName ?? ''].join(' ').toLowerCase()
      if (!hay.includes(query.toLowerCase())) return false
    }
    return true
  }), [items, batchFilter, statusFilter, query])

  const printItem = async (item: HistoryItem) => {
    let template = item.templateId ? await getTemplate(item.templateId) : null
    if (!template) {
      const all = await listTemplates()
      template = all.find(x => x.isDefault) ?? all[0] ?? null
    }
    if (!template) { toast('error', t('generate.noTemplates')); return }
    const letterhead = await getLetterhead()
    const ctx = { language: template.language, companyName: letterhead.companyName, signatures: await listSignatures() }
    const { html } = mergeTemplatePreview(template.bodyHtml, item.data, ctx)
    const letterheadHtml = renderLetterheadHtml(letterhead, template.showLetterhead)
    printLetterHtml(letterheadHtml + html, template)
  }

  const regenerate = async (item: HistoryItem) => {
    setBusy(item.id)
    try {
      let template = item.templateId ? await getTemplate(item.templateId) : null
      if (!template) {
        const all = await listTemplates()
        template = all.find(x => x.isDefault) ?? all[0] ?? null
      }
      if (!template) { toast('error', t('generate.noTemplates')); return }
      const letterhead = await getLetterhead()
      const out = await generateLetterPdf({ template, row: item.data, letterhead })
      await savePdf(item.id, out.filename, out.base64)
      await markRecord(item.id, { status: 'generated', error: null, filename: out.filename, templateId: template.id, templateName: template.name })
      refresh()
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const download = async (item: HistoryItem) => {
    setBusy(item.id)
    try {
      const pdf = await getPdf(item.id)
      if (pdf) downloadBase64Pdf(pdf.filename, pdf.pdfBase64)
      else toast('info', t('common.status.pending'))
    } finally {
      setBusy(null)
    }
  }

  const downloadZip = async () => {
    const generated = filtered.filter(i => i.hasPdf)
    if (generated.length === 0) return
    setBusy('__zip__')
    try {
      const zip = new JSZip()
      const usedNames = new Set<string>()
      for (const item of generated) {
        const pdf = await getPdf(item.id)
        if (pdf) addPdfToZip(zip, pdf, usedNames)
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'letters.zip'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } finally {
      setBusy(null)
    }
  }

  const downloadCombined = async () => {
    const generated = filtered.filter(i => i.hasPdf)
    if (generated.length === 0) return
    setBusy('__combined__')
    setCombinedProgress({ done: 0, total: generated.length })
    try {
      async function* storedPdfs() {
        for (const item of generated) {
          const pdf = await getPdf(item.id)
          if (pdf) yield pdf
        }
      }
      const count = await downloadCombinedPdf(storedPdfs(), 'letters-combined.pdf', done => {
        setCombinedProgress({ done, total: generated.length })
      })
      toast('success', t('generate.combinedReady', { count }))
    } catch (error) {
      toast('error', error instanceof Error ? error.message : String(error))
    } finally {
      setCombinedProgress(null)
      setBusy(null)
    }
  }

  const removeBatch = async () => {
    if (batchFilter === 'all') return
    if (!window.confirm(t('common.confirmDelete'))) return
    await deleteBatch(batchFilter)
    setBatchFilter('all')
    toast('info', t('history.deleteBatch'))
    refresh()
  }

  const generatedInView = filtered.filter(i => i.hasPdf).length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-.035em] text-brand-950 flex items-center gap-2"><HistoryIcon className="text-gold-500" /> {t('history.title')}</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t('history.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {batchFilter !== 'all' && (
            <button className="btn-danger text-xs" onClick={removeBatch}><Trash2 size={14} /> {t('history.deleteBatch')}</button>
          )}
          <button className="btn-smooth text-xs justify-center" onClick={downloadCombined} disabled={generatedInView === 0 || busy !== null}>
            {busy === '__combined__' ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
            {busy === '__combined__' && combinedProgress
              ? t('generate.combining', combinedProgress)
              : t('generate.downloadCombined', { count: generatedInView })}
          </button>
          <button className="btn-primary text-xs justify-center" onClick={downloadZip} disabled={generatedInView === 0 || busy !== null}>
            {busy === '__zip__' ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />} {t('common.downloadAll')} ({generatedInView})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-9" placeholder={t('history.searchPlaceholder')} value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <div className="relative">
          <select className="input appearance-none pr-8" value={batchFilter} onChange={e => setBatchFilter(e.target.value)} aria-label={t('generate.selectBatch')}>
            <option value="all">{t('history.allBatches')}</option>
            {batches.map(b => <option key={b.id} value={b.id}>{b.filename}</option>)}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
        <div className="relative">
          <select className="input appearance-none pr-8" value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'all' | RecordStatus)} aria-label={t('history.allStatuses')}>
            <option value="all">{t('history.allStatuses')}</option>
            <option value="generated">{t('common.status.generated')}</option>
            <option value="pending">{t('common.status.pending')}</option>
            <option value="failed">{t('common.status.failed')}</option>
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">{t('history.empty')}</div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#ececf3]">
              {filtered.map(item => <article key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-800 truncate">{item.filename ?? Object.values(item.data)[0] ?? `#${item.rowNumber}`}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500 truncate">{item.batchFilename} · {formatWhen(item.generatedAt, i18n.language)}</div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">{item.status === 'generated'
                    ? <span className="chip bg-emerald-100 text-emerald-800"><CheckCircle2 size={11} /> {t('common.status.generated')}</span>
                    : item.status === 'failed'
                      ? <span className="chip bg-red-100 text-red-700"><XCircle size={11} /> {t('common.status.failed')}</span>
                      : <span className="chip bg-amber-100 text-amber-800"><Clock size={11} /> {t('common.status.pending')}</span>}</div>
                </div>
                <WhatsAppStatus state={item.whatsappState} />
                <div className="text-[11px] text-slate-500 truncate">{item.templateName ?? t('nav.templates')} · {Object.values(item.data).slice(0, 2).join(' · ')}</div>
                <div className="grid grid-cols-3 gap-2">
                  <button className="btn-raised !px-1.5 !py-2.5 justify-center text-[11px]" title={t('common.download')} disabled={!item.hasPdf || busy === item.id} onClick={() => download(item)}><Download size={15} className="shrink-0" />{t('common.download')}</button>
                  <button className="btn-smooth !px-1.5 !py-2.5 justify-center text-[11px]" onClick={() => printItem(item)}><Printer size={15} className="shrink-0" />{t('history.print')}</button>
                  <button className="btn-ghost !px-1.5 !py-2.5 justify-center text-[11px]" disabled={busy === item.id} onClick={() => regenerate(item)}><RotateCw size={15} className="shrink-0" />{t('generate.regenerate')}</button>
                </div>
                {item.hasPdf && item.templateId && <button className="btn-positive-ghost w-full justify-center text-xs" disabled={shareBusy === item.id} onClick={() => openShare(item)}><WhatsAppIcon size={17} />{t('whatsapp.action')}</button>}
              </article>)}
            </div>
            <div className="hidden md:block overflow-auto max-h-[68vh]">
            <table className="min-w-full">
              <thead className="sticky top-0 bg-white z-10"><tr>
                <th className="th">{t('generate.row')}</th>
                <th className="th">{t('generate.record')}</th>
                <th className="th hidden md:table-cell">{t('nav.templates')}</th>
                <th className="th">{t('generate.statusLabel')}</th>
                <th className="th w-32">{t('generate.actions')}</th>
              </tr></thead>
              <tbody>
                {filtered.map(item => (
                  <tr key={item.id} className="bg-white hover:bg-brand-50/40">
                    <td className="td">
                      <div className="flex items-center gap-2">
                        <FileText size={16} className={item.hasPdf ? 'text-brand-700' : 'text-slate-300'} />
                        <div>
                          <div className="text-[13px] font-semibold text-slate-800 max-w-[200px] truncate">{item.filename ?? Object.values(item.data)[0] ?? `#${item.rowNumber}`}</div>
                          <div className="text-[10px] text-slate-400">{item.batchFilename} · {formatWhen(item.generatedAt, i18n.language)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="td text-[11px] text-slate-500 max-w-[140px] truncate">{Object.values(item.data).slice(0, 2).join(' · ')}</td>
                    <td className="td hidden md:table-cell text-[11px] text-slate-500 max-w-[150px] truncate">{item.templateName ?? '—'}</td>
                    <td className="td"><div className="flex flex-wrap gap-1">{item.status === 'generated'
                      ? <span className="chip bg-emerald-100 text-emerald-800 border border-emerald-200"><CheckCircle2 size={11} /> {t('common.status.generated')}</span>
                      : item.status === 'failed'
                        ? <span className="chip bg-red-100 text-red-700 border border-red-200" title={item.error ?? ''}><XCircle size={11} /> {t('common.status.failed')}</span>
                        : <span className="chip bg-amber-100 text-amber-800 border border-amber-200"><Clock size={11} /> {t('common.status.pending')}</span>}<WhatsAppStatus state={item.whatsappState} /></div>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-0.5">
                        <button className="btn-icon" title={t('common.download')} disabled={!item.hasPdf || busy === item.id} onClick={() => download(item)}>
                          {busy === item.id ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                        </button>
                        {item.hasPdf && item.templateId && <button className="btn-icon" title={t('whatsapp.action')} aria-label={t('whatsapp.action')} disabled={shareBusy === item.id} onClick={() => openShare(item)}><WhatsAppIcon size={18} /></button>}
                        <button className="btn-icon" title={t('history.print')} onClick={() => printItem(item)}><Printer size={16} /></button>
                        <button className="btn-icon" title={t('generate.regenerate')} disabled={busy === item.id} onClick={() => regenerate(item)}><RotateCw size={16} /></button>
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
      {share && <WhatsAppShare key={share.record.id} record={share.record} template={share.template} companyName={share.companyName} onStatusChange={state => setItems(items => items.map(i => i.id === share.record.id ? { ...i, whatsappState: state } : i))} onClose={() => setShare(null)} />}
    </div>
  )
}
