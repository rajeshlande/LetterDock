import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  UploadCloud, FileSpreadsheet, Loader2, Table2, Columns3, CheckCircle2,
  Download, FlaskConical, ArrowRight, AlertTriangle,
} from 'lucide-react'
import { MAX_SPREADSHEET_BYTES, readSheetNames, parseSheet } from '@/lib/excel'
import { SAMPLE_ROWS, downloadSampleExcel } from '@/lib/sample'
import { createBatch, initDb } from '@/db'
import { useToasts } from '@/store'
import clsx from '@/components/clsx'

export default function Upload() {
  const { t } = useTranslation()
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
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { initDb().catch(console.error) }, [])

  const applySheet = useCallback((data: ArrayBuffer, sheet: string) => {
    const parsed = parseSheet(data, sheet)
    setColumns(parsed.columns)
    setRows(parsed.rows)
    return parsed
  }, [])

  const handleFile = useCallback(async (file: File) => {
    setError(null)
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
      setError(t('upload.errorParse'))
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
    </div>
  )
}
