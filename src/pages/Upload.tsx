import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  UploadCloud, FileSpreadsheet, Loader2, Table2, Columns3, CheckCircle2,
  Download, FlaskConical, ArrowRight, AlertTriangle, Eye, Trash2, ChevronUp,
} from 'lucide-react'
import { MAX_SPREADSHEET_BYTES, MAX_SPREADSHEET_COLUMNS, MAX_SPREADSHEET_ROWS, readSheetNames, parseSheet } from '@/lib/excel'
import {
  MAX_SPREADSHEET_ARCHIVE_ENTRIES,
  MAX_SPREADSHEET_UNCOMPRESSED_BYTES,
  SPREADSHEET_ARCHIVE_TOO_COMPLEX,
  SPREADSHEET_ARCHIVE_TOO_LARGE,
  validateSpreadsheetArchive,
} from '@/lib/spreadsheetArchive'
import { SAMPLE_ROWS, downloadSampleExcel } from '@/lib/sample'
import { createBatch, deleteBatch, listBatches, listRecords } from '@/db'
import type { BatchWithStats, RecordRow } from '@/types'
import { formatWhen } from '@/lib/format'
import { useToasts } from '@/store'
import clsx from '@/components/clsx'

export default function Upload() {
  const { t, i18n } = useTranslation()
  const toast = useToasts(s => s.push)
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const bufferRef = useRef<ArrayBuffer | null>(null)
  const [fileName, setFileName] = useState('')
  const [batchName, setBatchName] = useState('')
  const [sheetNames, setSheetNames] = useState<string[]>([])
  const [sheetName, setSheetName] = useState('')
  const [columns, setColumns] = useState<string[]>([])
  const [rows, setRows] = useState<Record<string, string>[]>([])
  const [truncatedRows, setTruncatedRows] = useState(false)
  const [truncatedColumns, setTruncatedColumns] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedBatches, setSavedBatches] = useState<BatchWithStats[]>([])
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null)
  const [savedRows, setSavedRows] = useState<RecordRow[]>([])
  const [savedPage, setSavedPage] = useState(0)
  const [savedLoading, setSavedLoading] = useState(true)
  const [rowsLoading, setRowsLoading] = useState(false)
  const [deletingBatchId, setDeletingBatchId] = useState<string | null>(null)
  const rowsRequest = useRef(0)

  const refreshSavedBatches = useCallback(async () => {
    try { setSavedBatches(await listBatches()) }
    catch (e) { toast('error', String(e)) }
    finally { setSavedLoading(false) }
  }, [toast])

  // eslint-disable-next-line react/set-state-in-effect -- load persisted batches from IndexedDB on mount
  useEffect(() => { void refreshSavedBatches() }, [refreshSavedBatches])

  const applySheet = useCallback((data: ArrayBuffer, sheet: string) => {
    const parsed = parseSheet(data, sheet)
    setColumns(parsed.columns)
    setRows(parsed.rows)
    setTruncatedRows(parsed.truncatedRows)
    setTruncatedColumns(parsed.truncatedColumns)
    return parsed
  }, [])

  const handleFile = useCallback(async (file: File) => {
    setError(null)
    setTruncatedRows(false)
    setTruncatedColumns(false)
    if (file.size > MAX_SPREADSHEET_BYTES) {
      bufferRef.current = null
      setFileName('')
      setSheetNames([])
      setSheetName('')
      setColumns([])
      setRows([])
      setError(t('upload.tooLarge', { max: Math.round(MAX_SPREADSHEET_BYTES / 1024 / 1024) }))
      return
    }
    setParsing(true)
    try {
      const data = await file.arrayBuffer()
      validateSpreadsheetArchive(data)
      bufferRef.current = data
      const names = readSheetNames(data)
      if (names.length === 0) throw new Error('no sheets')
      const first = names[0]
      setSheetNames(names)
      setSheetName(first)
      setFileName(file.name)
      setBatchName(file.name.replace(/\.(xlsx|xls|csv)$/i, ''))
      const parsed = applySheet(data, first)
      if (parsed.rows.length === 0) setError(t('upload.noRows'))
    } catch (e) {
      console.error(e)
      if (e instanceof Error && e.message === SPREADSHEET_ARCHIVE_TOO_LARGE) {
        setError(t('upload.expandedTooLarge', { max: Math.round(MAX_SPREADSHEET_UNCOMPRESSED_BYTES / 1024 / 1024) }))
      } else if (e instanceof Error && e.message === SPREADSHEET_ARCHIVE_TOO_COMPLEX) {
        setError(t('upload.archiveTooComplex', { max: MAX_SPREADSHEET_ARCHIVE_ENTRIES }))
      } else {
        setError(t('upload.errorParse'))
      }
      bufferRef.current = null
      setFileName('')
      setSheetNames([])
      setSheetName('')
      setColumns([])
      setRows([])
    } finally {
      setParsing(false)
    }
  }, [applySheet, t])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }, [handleFile])

  const onSheetChange = (sheet: string) => {
    setSheetName(sheet)
    if (bufferRef.current) applySheet(bufferRef.current, sheet)
  }

  const toggleSavedBatch = async (id: string) => {
    if (selectedBatchId === id) {
      rowsRequest.current++
      setSelectedBatchId(null)
      setSavedRows([])
      setSavedPage(0)
      return
    }
    const request = ++rowsRequest.current
    setSelectedBatchId(id)
    setSavedRows([])
    setSavedPage(0)
    setRowsLoading(true)
    try {
      const result = await listRecords(id)
      if (rowsRequest.current === request) setSavedRows(result)
    } catch (e) {
      if (rowsRequest.current === request) toast('error', String(e))
    } finally {
      if (rowsRequest.current === request) setRowsLoading(false)
    }
  }

  const removeSavedBatch = async (batch: BatchWithStats) => {
    if (!window.confirm(t('upload.deleteConfirm', { name: batch.filename }))) return
    setDeletingBatchId(batch.id)
    try {
      await deleteBatch(batch.id)
      if (selectedBatchId === batch.id) {
        rowsRequest.current++
        setSelectedBatchId(null)
        setSavedRows([])
        setSavedPage(0)
      }
      await refreshSavedBatches()
      toast('success', t('upload.deleteSuccess'))
    } catch (e) {
      toast('error', String(e))
    } finally {
      setDeletingBatchId(null)
    }
  }

  const save = async () => {
    if (rows.length === 0) return
    setSaving(true)
    try {
      const batch = await createBatch(batchName.trim() || fileName || 'Batch', sheetName, rows)
      toast('success', t('upload.savedToast', { count: batch.rowCount }))
      navigate('/generate', { state: { batchId: batch.id } })
    } catch (e) {
      console.error(e)
      toast('error', String(e))
    } finally {
      setSaving(false)
    }
  }

  const loadDemo = async () => {
    setSaving(true)
    try {
      const batch = await createBatch('Demo Employees (sample)', 'Employees', SAMPLE_ROWS)
      toast('success', t('upload.savedToast', { count: batch.rowCount }))
      navigate('/generate', { state: { batchId: batch.id } })
    } catch (e) {
      toast('error', String(e))
    } finally {
      setSaving(false)
    }
  }

  const selectedBatch = savedBatches.find(batch => batch.id === selectedBatchId)
  const savedColumns = Object.keys(savedRows[0]?.data ?? {})
  const savedPageSize = 20
  const savedPageCount = Math.max(1, Math.ceil(savedRows.length / savedPageSize))
  const savedPageRows = savedRows.slice(savedPage * savedPageSize, (savedPage + 1) * savedPageSize)
  const savedFrom = savedRows.length ? savedPage * savedPageSize + 1 : 0
  const savedTo = Math.min((savedPage + 1) * savedPageSize, savedRows.length)

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-.035em] text-brand-950">{t('upload.title')}</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t('upload.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost text-xs" onClick={downloadSampleExcel}><Download size={14} /> {t('upload.sample')}</button>
          <button className="btn-ghost text-xs" onClick={loadDemo} disabled={saving}><FlaskConical size={14} /> {t('upload.demo')}</button>
        </div>
      </div>

      {/* Drop zone */}
      <div
        role="button" tabIndex={0} aria-label={t('upload.dropTitle')}
        onClick={() => fileRef.current?.click()}
        onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={clsx(
          'card relative flex cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed px-6 py-10 transition-all',
          dragOver ? 'border-brand-500 bg-brand-50 scale-[1.01]' : 'border-brand-200 hover:border-brand-400 hover:bg-brand-50/40',
        )}
      >
        <input
          ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }}
        />
        {parsing ? (
          <><Loader2 className="animate-spin text-brand-700" size={36} /><div className="text-sm font-semibold text-brand-800">{t('upload.parsing')}</div></>
        ) : (
          <>
            <UploadCloud size={40} className="text-brand-700" strokeWidth={1.6} />
            <div className="text-base font-bold text-brand-950">{fileName || t('upload.dropTitle')}</div>
            <div className="text-xs text-slate-500">{t('upload.dropHint')}</div>
          </>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><AlertTriangle size={17} /> {error}</div>
      )}

      {rows.length > 0 && (
        <div className="card p-5 space-y-5">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-[220px] flex-1">
              <label className="label" htmlFor="batch-name">{t('upload.batchName')}</label>
              <input id="batch-name" className="input" value={batchName} onChange={e => setBatchName(e.target.value)} placeholder={t('upload.batchNamePlaceholder')} />
            </div>
            {sheetNames.length > 1 && (
              <div>
                <label className="label" htmlFor="sheet">{t('upload.sheet')}</label>
                <select id="sheet" className="input" value={sheetName} onChange={e => onSheetChange(e.target.value)}>
                  {sheetNames.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            )}
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-800 text-sm font-bold">
              <CheckCircle2 size={16} /> {rows.length} {t('upload.rowsDetected')}
            </div>
          </div>
          {(truncatedRows || truncatedColumns) && (
            <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {truncatedRows && <p>{t('upload.rowLimit', { max: MAX_SPREADSHEET_ROWS })}</p>}
              {truncatedColumns && <p>{t('upload.columnLimit', { max: MAX_SPREADSHEET_COLUMNS })}</p>}
            </div>
          )}

          {/* Columns */}
          <div>
            <div className="label flex items-center gap-1.5"><Columns3 size={13} /> {t('upload.columnsDetected', { count: columns.length })}</div>
            <div className="flex flex-wrap gap-1.5">
              {columns.map(c => <span key={c} className="chip bg-brand-50 text-brand-800 border border-brand-200">{`{{${c}}}`}</span>)}
            </div>
          </div>

          {/* Preview table */}
          <div>
            <div className="label flex items-center gap-1.5"><Table2 size={13} /> {t('upload.preview')} <span className="normal-case font-normal text-slate-400">· {t('upload.firstRows', { count: Math.min(8, rows.length) })}</span></div>
            <div className="overflow-auto rounded-xl border border-slate-200 max-h-80">
              <table className="min-w-full text-left">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>{columns.map(c => <th key={c} className="th">{c}</th>)}</tr>
                </thead>
                <tbody className="bg-white">
                  {rows.slice(0, 8).map((r, i) => (
                    <tr key={i} className="odd:bg-white even:bg-slate-50/60">
                      {columns.map(c => <td key={c} className="td whitespace-nowrap">{r[c]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <button className="btn-primary text-base px-6 py-3" onClick={save} disabled={saving || rows.length === 0}>
              {saving ? <Loader2 size={18} className="animate-spin" /> : <FileSpreadsheet size={18} />}
              {t('upload.saveBatch')} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      <section className="card overflow-hidden" aria-labelledby="uploaded-data-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#fcfcff] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><FileSpreadsheet size={20} /></span>
            <div className="min-w-0">
              <h2 id="uploaded-data-title" className="font-semibold text-slate-900">{t('upload.uploadedTitle')}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{t('upload.uploadedSubtitle')}</p>
            </div>
          </div>
          {!savedLoading && savedBatches.length > 0 && <span className="chip bg-brand-50 text-brand-800 border border-brand-100">{t('upload.savedBatchCount', { count: savedBatches.length })}</span>}
        </div>

        {savedLoading ? (
          <div className="flex items-center gap-2 p-5 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />{t('common.loading')}</div>
        ) : savedBatches.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">{t('upload.noUploaded')}</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {savedBatches.map(batch => (
              <article key={batch.id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <FileSpreadsheet size={19} className="mt-0.5 shrink-0 text-brand-700" />
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-semibold text-slate-900" title={batch.filename}>{batch.filename}</h3>
                      <p className="mt-1 text-xs text-slate-500">{batch.sheetName} · {batch.rowCount} {t('common.rows')} · {formatWhen(batch.uploadedAt, i18n.language)}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="chip bg-emerald-50 text-emerald-800 border border-emerald-100">{batch.generatedCount} {t('common.status.generated')}</span>
                        {batch.failedCount > 0 && <span className="chip bg-red-50 text-red-700 border border-red-100">{batch.failedCount} {t('common.status.failed')}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-3">
                    <button type="button" className="btn-smooth justify-center text-xs" aria-expanded={selectedBatchId === batch.id} onClick={() => void toggleSavedBatch(batch.id)}>
                      {selectedBatchId === batch.id ? <ChevronUp size={15} /> : <Eye size={15} />}
                      {selectedBatchId === batch.id ? t('upload.hideData') : t('upload.viewData')}
                    </button>
                    <button type="button" className="btn-raised justify-center text-xs" onClick={() => navigate('/generate', { state: { batchId: batch.id } })}>
                      <ArrowRight size={15} />{t('upload.openGenerate')}
                    </button>
                    <button type="button" className="btn-danger justify-center text-xs" disabled={deletingBatchId !== null} onClick={() => void removeSavedBatch(batch)}>
                      {deletingBatchId === batch.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                      {t('upload.deleteBatch')}
                    </button>
                  </div>
                </div>

                {selectedBatchId === batch.id && (
                  <div className="mt-4 border-t border-slate-200 pt-4">
                    {rowsLoading ? (
                      <div className="flex items-center gap-2 py-4 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />{t('upload.loadingData')}</div>
                    ) : savedRows.length === 0 ? (
                      <p className="py-4 text-sm text-slate-500">{t('upload.noRows')}</p>
                    ) : (
                      <>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="max-w-full break-words text-xs text-slate-500"><span className="font-semibold text-slate-700">{selectedBatch?.filename}</span> · {t('upload.showingSavedRows', { from: savedFrom, to: savedTo, count: savedRows.length })}</p>
                          {savedPageCount > 1 && <div className="flex items-center gap-2">
                            <button type="button" className="btn-raised !min-h-9 !px-3 text-xs" disabled={savedPage === 0} onClick={() => setSavedPage(page => Math.max(0, page - 1))}>{t('upload.previousPage')}</button>
                            <span className="text-xs tabular-nums text-slate-500">{savedPage + 1} / {savedPageCount}</span>
                            <button type="button" className="btn-raised !min-h-9 !px-3 text-xs" disabled={savedPage + 1 >= savedPageCount} onClick={() => setSavedPage(page => Math.min(savedPageCount - 1, page + 1))}>{t('upload.nextPage')}</button>
                          </div>}
                        </div>
                        <div className="max-h-80 overflow-auto rounded-xl border border-slate-200">
                          <table className="min-w-full text-left">
                            <thead className="sticky top-0 bg-slate-50"><tr>
                              <th className="th">#</th>
                              {savedColumns.map(column => <th key={column} className="th">{column}</th>)}
                            </tr></thead>
                            <tbody className="bg-white">
                              {savedPageRows.map(record => <tr key={record.id} className="odd:bg-white even:bg-slate-50/60">
                                <td className="td text-xs text-slate-500">{record.rowNumber}</td>
                                {savedColumns.map(column => <td key={column} className="td whitespace-nowrap">{record.data[column]}</td>)}
                              </tr>)}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
