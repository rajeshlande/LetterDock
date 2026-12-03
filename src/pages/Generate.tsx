import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import JSZip from 'jszip'
import {
  FilePlus2, FileSpreadsheet, FileText, Download, Archive, Eye, Printer,
  RotateCw, CheckCircle2, XCircle, Clock, Loader2, X, ChevronRight, Search,
} from 'lucide-react'
import {
  listBatches, listTemplates, listRecords, markRecord, savePdf, getPdf, getLetterhead, initDb, listSignatures,
} from '@/db'
import type { BatchWithStats, Letterhead, RecordRow, Template, Signature } from '@/types'
import { generateLetterPdf } from '@/lib/pdf'
import { mergeFilenamePattern, mergeTemplatePreview } from '@/lib/merge'
import { sanitizeFilename, downloadBase64Pdf } from '@/lib/format'
import { addPdfToZip, downloadCombinedPdf } from '@/lib/pdfExport'
import { fillDocxTemplate, inspectDocxTemplate, validateDocxTemplate, DOCX_MIME } from '@/lib/docx'
import { printLetterHtml } from '@/lib/print'
import { useToasts } from '@/store'
import LanguageChip from '@/components/LanguageChip'
import clsx from '@/components/clsx'
import { previewFont } from '@/lib/letterFont'
import { renderLetterheadHtml, sanitizeLetterHtml } from '@/lib/letterHtml'
import WhatsAppShare, { WhatsAppIcon } from '@/components/WhatsAppShare'
import WhatsAppStatus from '@/components/WhatsAppStatus'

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
  const [combinedProgress, setCombinedProgress] = useState<{ done: number; total: number } | null>(null)
  const [docxTemplate, setDocxTemplate] = useState<{ name: string; bytes: ArrayBuffer } | null>(null)
  const [docxProgress, setDocxProgress] = useState<{ done: number; total: number } | null>(null)
  const [busyRow, setBusyRow] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewState>(null)
  const [shareRecord, setShareRecord] = useState<RecordRow | null>(null)
  const [recordQuery, setRecordQuery] = useState('')
  const [recordFilter, setRecordFilter] = useState<'all' | 'pending' | 'generated' | 'failed'>('all')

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
      setRecords(rs => rs.map(r => r.id === rec.id ? { ...r, status: 'generated', filename: out.filename, generatedAt: new Date().toISOString(), error: null, templateId: template.id, templateName: template.name, whatsappState: null } : r))
      return true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      await markRecord(rec.id, { status: 'failed', error: msg, filename: null })
      setRecords(rs => rs.map(r => r.id === rec.id ? { ...r, status: 'failed', error: msg } : r))
      return false
    }
  }, [template, letterhead])

  const generateAll = async (force = false) => {
    if (force && !window.confirm(t('generateUX.regenerateConfirm'))) return
    const list = force ? [...records] : records.filter(r => r.status !== 'generated')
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
      const usedNames = new Set<string>()
      for (const rec of generated) {
        const pdf = await getPdf(rec.id)
        if (pdf) addPdfToZip(zip, pdf, usedNames)
      }
      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'letters.zip'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } finally { setBusyRow(null) }
  }

  const onDocxFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      validateDocxTemplate(file)
      const bytes = await file.arrayBuffer()
      await inspectDocxTemplate(bytes)
      setDocxTemplate({ name: file.name, bytes })
    } catch (error) {
      setDocxTemplate(null)
      toast('error', error instanceof Error ? error.message : String(error))
    }
  }

  const generateDocxBatch = async () => {
    if (!docxTemplate || !template || !batch || records.length === 0) return
    setBusyRow('__docx__')
    setDocxProgress({ done: 0, total: records.length })
    try {
      const archive = new JSZip()
      const usedNames = new Set<string>()
      const companyName = letterhead?.companyName ?? ''
      let expandedBytes = 0
      const maxExpandedBytes = 128 * 1024 * 1024
      const wordTemplate = { ...template, filenamePattern: template.filenamePattern.replace(/\.pdf$/i, '') }
      for (let index = 0; index < records.length; index++) {
        const record = records[index]
        const bytes = await fillDocxTemplate(docxTemplate.bytes, record.data, wordTemplate, letterhead ?? { companyName: '', address: '', phone: '', email: '', website: '', logoDataUri: '', alignment: 'left' })
        expandedBytes += bytes.byteLength
        if (expandedBytes > maxExpandedBytes) throw new Error('Word archive exceeds the 128 MB processing limit. Narrow the batch and retry.')
        const stem = sanitizeFilename(mergeFilenamePattern(wordTemplate.filenamePattern, record.data, { language: template.language, companyName }))
        let filename = `${stem || `row-${record.rowNumber}`}.docx`
        let suffix = 2
        while (usedNames.has(filename.toLowerCase())) filename = `${stem || `row-${record.rowNumber}`} (${suffix++}).docx`
        usedNames.add(filename.toLowerCase())
        archive.file(filename, bytes, { binary: true })
        setDocxProgress({ done: index + 1, total: records.length })
      }
      const blob = await archive.generateAsync({ type: 'blob', compression: 'DEFLATE' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${sanitizeFilename(batch.filename.replace(/\.[^.]+$/, ''))}-word-letters.zip`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (error) {
      toast('error', error instanceof Error ? error.message : String(error))
    } finally {
      setDocxProgress(null)
      setBusyRow(null)
    }
  }

  const downloadCombined = async () => {
    const generated = records.filter(r => r.status === 'generated')
    if (generated.length === 0) return
    setBusyRow('__combined__')
    setCombinedProgress({ done: 0, total: generated.length })
    try {
      async function* storedPdfs() {
        for (const rec of generated) {
          const pdf = await getPdf(rec.id)
          if (pdf) yield pdf
        }
      }
      const batchName = sanitizeFilename((batch?.filename ?? 'letters').replace(/\.[^.]+$/, ''))
      const count = await downloadCombinedPdf(storedPdfs(), `${batchName}-combined.pdf`, done => {
        setCombinedProgress({ done, total: generated.length })
      })
      toast('success', t('generate.combinedReady', { count }))
    } catch (error) {
      toast('error', error instanceof Error ? error.message : String(error))
    } finally {
      setCombinedProgress(null)
      setBusyRow(null)
    }
  }

  const statusChip = (s: RecordRow['status']) => s === 'generated'
    ? <span className="chip bg-emerald-100 text-emerald-800 border border-emerald-200"><CheckCircle2 size={11} /> {t('common.status.generated')}</span>
    : s === 'failed'
      ? <span className="chip bg-red-100 text-red-700 border border-red-200"><XCircle size={11} /> {t('common.status.failed')}</span>
      : <span className="chip bg-amber-100 text-amber-800 border border-amber-200"><Clock size={11} /> {t('common.status.pending')}</span>

  const doneCount = records.filter(r => r.status === 'generated').length
  const remaining = records.length - doneCount
  const failedCount = records.filter(r => r.status === 'failed').length
  const visibleRecords = records.filter(r => (recordFilter === 'all' || r.status === recordFilter) && (!recordQuery || [r.filename ?? '', ...Object.values(r.data), String(r.rowNumber)].join(' ').toLowerCase().includes(recordQuery.toLowerCase())))
  const primaryOf = (rec: RecordRow) => Object.values(rec.data)[0] || `${t('generate.row')} ${rec.rowNumber}`
  const secondaryOf = (rec: RecordRow) => {
    const vals = Object.values(rec.data)
    return vals.slice(1, 3).filter(Boolean).join(' · ')
  }

  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-[#dce4ee] bg-white px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-600">{t('generateUX.eyebrow')}</p>
            <h1 className="mt-1 text-2xl sm:text-[30px] font-semibold text-[#202135] flex items-center gap-2.5"><FilePlus2 size={25} className="shrink-0 text-[#2366d4]" />{t('generate.title')}</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 max-w-xl">{t('generateUX.intro')}</p>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#dce4ee] bg-[#f7f9fc] px-4 py-3 sm:min-w-[180px]">
            <div><p className="text-xs text-slate-600">{t('generateUX.completion')}</p><p className="text-xl font-semibold tabular-nums text-[#202135]">{doneCount}<span className="text-sm font-normal text-slate-600"> / {records.length}</span></p></div>
            <div className="text-sm font-semibold tabular-nums text-[#1b5bb6]">{records.length ? Math.round(doneCount / records.length * 100) : 0}%</div>
          </div>
        </div>
      </header>

      <div className="space-y-5">
        {/* Clear batch/template choices, then one action for unfinished rows. */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_280px] gap-4 items-stretch">
          <section className="card p-5 border-t-[3px] border-t-[#cbd8ea]">
            <div className="flex justify-between items-center mb-3"><div><span className="text-[10px] font-semibold text-slate-600">{t('generateUX.stepOne')}</span><div className="font-semibold text-slate-900">{t('generate.selectBatch')}</div></div><Link to="/upload" className="text-xs font-semibold text-brand-700 hover:underline">{t('generateUX.newBatch')}</Link></div>
            {batches.length === 0 ? (
              <div className="text-sm text-slate-500 py-3">{t('generate.noBatches')} <Link className="text-brand-700 font-semibold underline" to="/upload">{t('generate.goUpload')}</Link></div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {batches.map(b => (
                  <button key={b.id} onClick={() => setBatchId(b.id)}
                    className={clsx(
                      'w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-[color,background-color,border-color,box-shadow]',
                      b.id === batchId ? 'border-[#5f91d9] bg-[#f2f7ff] ring-1 ring-[#c8dbf4] shadow-sm' : 'border-slate-200 hover:border-brand-300 bg-white',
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

          <section className="card p-5 border-t-[3px] border-t-[#cbd8ea]">
            <div className="flex justify-between items-center mb-3"><div><span className="text-[10px] font-semibold text-slate-600">{t('generateUX.stepTwo')}</span><div className="font-semibold text-slate-900">{t('generate.selectTemplate')}</div></div><Link to="/templates" className="text-xs font-semibold text-brand-700 hover:underline">{t('generateUX.manage')}</Link></div>
            {templates.length === 0 ? (
              <div className="text-sm text-slate-500 py-3">{t('generate.noTemplates')} <Link className="text-brand-700 font-semibold underline" to="/templates">{t('nav.templates')}</Link></div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {templates.map(tpl => (
                  <button key={tpl.id} onClick={() => setTemplateId(tpl.id)}
                    className={clsx(
                      'w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-[color,background-color,border-color,box-shadow]',
                      tpl.id === templateId ? 'border-[#5f91d9] bg-[#f2f7ff] ring-1 ring-[#c8dbf4] shadow-sm' : 'border-slate-200 hover:border-brand-300 bg-white',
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
          <div className="card p-5 bg-[#f5f7fa] !border-[#e2e8f0] text-slate-800 flex flex-col justify-between">
            <div><div className="text-[11px] text-slate-600 font-semibold">{t('generateUX.stepThree')}</div><div className="mt-2 text-[24px] font-bold tracking-tight text-brand-950">{remaining} <span className="text-sm font-medium text-slate-500">{t('generateUX.remaining')}</span></div></div>
            <div className="text-xs text-slate-500 truncate">{batch?.filename ?? t('generate.selectBatch')}</div>
            <button className="btn-gold w-full justify-center mt-3 text-sm py-2.5" onClick={() => generateAll()} disabled={!batch || !template || remaining === 0 || progress !== null}>
              {progress
                ? <><Loader2 size={16} className="animate-spin" /> {t('generate.generating', { done: progress.done, total: progress.total })}</>
                : <><FilePlus2 size={16} /> {t('generateUX.generateRemaining', { count: remaining })}</>}
            </button>
            {progress && (
              <div className="mt-2 h-2 w-full rounded-full bg-brand-100 overflow-hidden">
                <div className="h-full bg-brand-500" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            )}
            {doneCount > 0 && <button className="mt-2 text-xs font-semibold text-brand-700 hover:underline disabled:opacity-50" disabled={progress !== null} onClick={() => generateAll(true)}>{t('generateUX.regenerateAll')}</button>}
            <button className="btn-smooth w-full justify-center mt-2 text-xs" onClick={downloadCombined} disabled={doneCount === 0 || busyRow !== null || progress !== null}>
              {busyRow === '__combined__' ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
              {busyRow === '__combined__' && combinedProgress
                ? t('generate.combining', combinedProgress)
                : t('generate.downloadCombined', { count: doneCount })}
            </button>
            <button className="btn-raised w-full justify-center mt-2 text-xs" onClick={downloadZip} disabled={doneCount === 0 || busyRow !== null || progress !== null}>
              {busyRow === '__zip__' ? <Loader2 size={15} className="animate-spin" /> : <Archive size={15} />} {t('generate.zipAll')}
            </button>
            <div className="mt-4 border-t border-slate-200 pt-3 space-y-2">
              <label className="block text-xs font-semibold text-slate-700" htmlFor="docx-template-file">{t('generate.docxTemplate')}</label>
              <input id="docx-template-file" aria-label={t('generate.docxTemplate')} type="file" accept={`.docx,${DOCX_MIME}`} onChange={onDocxFileSelected} className="block w-full text-[11px] text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-white file:px-2 file:py-1.5 file:text-xs file:font-medium" />
              {docxTemplate && <p className="truncate text-[10px] text-slate-500" title={docxTemplate.name}>{docxTemplate.name}</p>}
              <p className="text-[10px] leading-relaxed text-slate-500">{t('generate.docxHint')} <code className="font-mono text-slate-700">{'{{Name}}'} · {'{{today}}'} · {'{{company_name}}'}</code></p>
              <button type="button" className="btn-secondary w-full justify-center text-xs" onClick={generateDocxBatch} disabled={!docxTemplate || !template || !batch || records.length === 0 || busyRow !== null || progress !== null}>
                {docxProgress ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                {docxProgress ? t('generate.docxProgress', docxProgress) : t('generate.docxDownload')}
              </button>
            </div>
          </div>
        </div>

        {/* ===== Records table ===== */}
        <div className="min-w-0">
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 px-4 py-4 sm:px-5 bg-[#fcfcff] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-semibold text-slate-900">{t('generate.records')}</h2><p className="text-xs text-slate-500">{t('generateUX.recordsHint')}</p></div>
                <span className="text-xs text-slate-500">{t('generateUX.showing', { visible: visibleRecords.length, total: records.length })}</span></div>
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">{(['all', 'pending', 'generated', 'failed'] as const).map(state =>
                  <button key={state} type="button" aria-pressed={recordFilter === state} className={clsx('inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors', recordFilter === state ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-brand-300')} onClick={() => setRecordFilter(state)}>
                    {state === 'all' ? t('generateUX.all') : t(`common.status.${state}`)} <span className="opacity-70">{state === 'all' ? records.length : state === 'generated' ? doneCount : state === 'failed' ? failedCount : records.length - doneCount - failedCount}</span>
                  </button>)}</div>
                <div className="relative sm:w-60"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label={t('generateUX.search')} className="input !pl-9 !py-2 text-xs" placeholder={t('generateUX.search')} value={recordQuery} onChange={e => setRecordQuery(e.target.value)} /></div>
              </div>
            </div>
            {records.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">{t('generate.selectPrompt')}</div>
            ) : visibleRecords.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">{t('generateUX.noMatches')}</p> : (
              <>
                <div className="md:hidden divide-y divide-[#ececf3]">
                  {visibleRecords.map(rec => <article key={rec.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-800 truncate">{primaryOf(rec)}</div>
                        <div className="text-[11px] text-slate-500 truncate">#{rec.rowNumber} · {secondaryOf(rec)}</div>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">{statusChip(rec.status)}<WhatsAppStatus state={rec.whatsappState} /></div>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate" title={rec.filename ?? filenameFor(rec)}>{rec.filename ?? filenameFor(rec)}</div>
                    {rec.status === 'failed' && rec.error && <p className="text-[11px] text-red-600">{rec.error}</p>}
                    <div className="grid grid-cols-3 gap-2">
                      <button className="btn-smooth !px-1.5 !py-2.5 justify-center text-[11px]" onClick={() => setPreview({ record: rec })}><Eye size={15} className="shrink-0" />{t('generate.preview')}</button>
                      <button className="btn-raised !px-1.5 !py-2.5 justify-center text-[11px]" disabled={busyRow === rec.id} onClick={() => downloadRec(rec)}>{busyRow === rec.id ? <Loader2 size={15} className="animate-spin shrink-0" /> : <Download size={15} className="shrink-0" />}{t('common.download')}</button>
                      <button className="btn-ghost !px-1.5 !py-2.5 justify-center text-[11px]" disabled={busyRow === rec.id} onClick={async () => { setBusyRow(rec.id); await generateOne(rec); setBusyRow(null) }}><RotateCw size={15} className="shrink-0" />{t('generate.regenerate')}</button>
                    </div>
                    {rec.status === 'generated' && rec.templateId && templates.some(x => x.id === rec.templateId) && <button className="btn-positive-ghost w-full justify-center text-xs" onClick={() => setShareRecord(rec)}><WhatsAppIcon size={17} />{t('whatsapp.action')}</button>}
                  </article>)}
                </div>
                <div className="hidden md:block overflow-auto max-h-[62vh]">
                <table className="min-w-full">
                  <thead className="sticky top-0 bg-white z-10"><tr>
                    <th className="th w-10">#</th><th className="th">{t('generate.record')}</th><th className="th hidden md:table-cell">{t('generate.file')}</th><th className="th">{t('generate.statusLabel')}</th><th className="th w-28">{t('generate.actions')}</th>
                  </tr></thead>
                  <tbody>
                    {visibleRecords.map(rec => (
                      <tr key={rec.id} className="bg-white hover:bg-brand-50/40">
                        <td className="td font-mono text-[11px] text-slate-500">{rec.rowNumber}</td>
                        <td className="td">
                          <div className="text-[13px] font-semibold text-slate-800 max-w-[180px] truncate">{primaryOf(rec)}</div>
                          <div className="text-[10.5px] text-slate-500 max-w-[180px] truncate">{secondaryOf(rec)}</div>
                          {rec.status === 'failed' && rec.error && <div className="text-[10px] text-red-600 max-w-[220px] truncate" title={rec.error}>{rec.error}</div>}
                        </td>
                        <td className="td hidden md:table-cell"><span className="font-mono text-[10.5px] text-slate-600 max-w-[170px] block truncate" title={rec.filename ?? filenameFor(rec)}>{rec.filename ?? filenameFor(rec)}</span></td>
                        <td className="td"><div className="flex flex-wrap gap-1">{statusChip(rec.status)}<WhatsAppStatus state={rec.whatsappState} /></div></td>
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

      {shareRecord && templates.find(x => x.id === shareRecord.templateId) && <WhatsAppShare key={shareRecord.id} record={shareRecord} template={templates.find(x => x.id === shareRecord.templateId)!} companyName={letterhead?.companyName ?? ''} onStatusChange={state => setRecords(rs => rs.map(r => r.id === shareRecord.id ? { ...r, whatsappState: state } : r))} onClose={() => setShareRecord(null)} />}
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
  const letterheadHtml = renderLetterheadHtml(letterhead, template.showLetterhead)

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 backdrop-blur-sm p-3 sm:p-6" role="dialog" aria-modal="true">
      <div className="ml-auto flex items-center gap-2 mb-2">
        <button className="btn bg-white/10 text-white border border-white/20 hover:bg-white/20 text-xs" onClick={() => printLetterHtml(letterheadHtml + html, template)}><Printer size={14} /> {t('history.print')}</button>
        <button className="btn bg-gold-500 text-brand-950 hover:bg-gold-400 text-xs" onClick={onDownload}><Download size={14} /> {t('common.download')}</button>
        <button className="btn bg-white/10 text-white border border-white/20 hover:bg-white/20" onClick={onClose} aria-label={t('common.close')}><X size={16} /></button>
      </div>
      <div className="flex-1 overflow-auto rounded-xl bg-slate-200 p-4 sm:p-6">
        <div className="letter-sheet bg-white shadow-2xl mx-auto px-[18mm] py-[14mm] font-serif text-[12px] leading-6 text-slate-900" style={{ fontFamily: previewFont(template) }}
          dangerouslySetInnerHTML={{ __html: sanitizeLetterHtml(letterheadHtml + html) }} />
      </div>
    </div>
  )
}
