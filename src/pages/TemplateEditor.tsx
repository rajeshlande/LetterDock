import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import Placeholder from '@tiptap/extension-placeholder'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableCell } from '@tiptap/extension-table-cell'
import { TableHeader } from '@tiptap/extension-table-header'
import {
  ArrowLeft, Save, Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  AlignLeft, AlignCenter, AlignRight, List, ListOrdered, Heading1, Heading2, Heading3,
  Table as TableIcon, CalendarDays, Building2, AlertTriangle, CheckCircle2, Loader2, PenLine,
} from 'lucide-react'
import { getTemplate, saveTemplate, getLetterhead, listBatches, listRecords, listSignatures } from '@/db'
import type { Letterhead, LetterLanguage, Template, Signature } from '@/types'
import { extractPlaceholders, mergeTemplatePreview } from '@/lib/merge'
import { SAMPLE_ROWS, SAMPLE_COLUMNS } from '@/lib/sample'
import { useToasts } from '@/store'
import LanguageChip from '@/components/LanguageChip'
import clsx from '@/components/clsx'
import { previewFont } from '@/lib/letterFont'
import { columnValue, mergeWhatsAppMessage } from '@/lib/whatsapp'
import { safeRasterDataUri, sanitizeLetterHtml } from '@/lib/letterHtml'

const blankTemplate = (): Template => ({
  id: '', name: '', language: 'en', fontFamily: 'noto', isDefault: false, pageSize: 'A4',
  marginTop: 18, marginRight: 20, marginBottom: 18, marginLeft: 20,
  bodyHtml: '<p>Dear {{Name}},</p><p></p><p>Yours sincerely,</p>', filenamePattern: '{{Name}}_{{Employee ID}}_Letter',
  whatsappPhoneColumn: 'Phone', whatsappMessage: 'Hello {{Name}},\nPlease find your letter attached.\nRegards,\n{{company_name}}',
  showLetterhead: true, pageNumbers: true,
  createdAt: '', updatedAt: '',
})

export default function TemplateEditor() {
  const { id } = useParams<{ id: string }>()
  const isNew = id === 'new'
  const { t } = useTranslation()
  const toast = useToasts(s => s.push)
  const navigate = useNavigate()

  const [form, setForm] = useState<Template>(blankTemplate())
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit')
  const [bodyHtml, setBodyHtml] = useState('')
  const [letterhead, setLetterhead] = useState<Letterhead | null>(null)
  const [signatures, setSignatures] = useState<Signature[]>([])
  const [sampleRows, setSampleRows] = useState<Record<string, string>[]>(SAMPLE_ROWS)
  const [sampleCols, setSampleCols] = useState<string[]>(SAMPLE_COLUMNS)
  const [sampleIndex, setSampleIndex] = useState(0)

  // Load template (or leave blank for "new")
  useEffect(() => {
    if (isNew) { setBodyHtml(blankTemplate().bodyHtml); setForm(blankTemplate()); return }
    getTemplate(id!).then(tpl => {
      if (tpl) { setForm(tpl); setBodyHtml(sanitizeLetterHtml(tpl.bodyHtml)) }
      else toast('error', 'Not found')
      setLoading(false)
    }).catch(e => { toast('error', String(e)); setLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Letterhead + sample columns from most recent batch
  useEffect(() => {
    getLetterhead().then(setLetterhead).catch(console.error)
    listSignatures().then(setSignatures).catch(console.error)
    ;(async () => {
      try {
        const batches = await listBatches()
        if (batches.length > 0) {
          const recs = await listRecords(batches[0].id)
          const sample = recs.slice(0, 25).map(r => r.data)
          if (sample.length > 0) { setSampleRows(sample); setSampleCols(Object.keys(sample[0])) }
        }
      } catch (e) { console.error(e) }
    })()
  }, [])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder: '…' }),
      Table.configure({ resizable: true }),
      TableRow, TableHeader, TableCell,
    ],
    content: bodyHtml || '<p></p>',
    editorProps: { attributes: { class: 'tiptap font-serif' } },
    onUpdate: ({ editor }) => setBodyHtml(editor.getHTML()),
  })

  // Push loaded body HTML into the editor once available (edit mode)
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => {
    if (editor && bodyHtml && !hydrated) {
      editor.commands.setContent(bodyHtml)
      setHydrated(true)
    }
  }, [editor, bodyHtml, hydrated])

  const sampleRow = sampleRows[Math.min(sampleIndex, sampleRows.length - 1)] ?? SAMPLE_ROWS[0]
  const ctx = useMemo(() => ({ language: form.language, companyName: letterhead?.companyName ?? '', signatures }), [form.language, letterhead, signatures])

  const { html: previewHtml, missing } = useMemo(
    () => mergeTemplatePreview(bodyHtml || '', sampleRow, ctx),
    [bodyHtml, sampleRow, ctx],
  )
  const waPreview = useMemo(() => mergeWhatsAppMessage(form, sampleRow, ctx.companyName), [form, sampleRow, ctx.companyName])
  const usedPlaceholders = useMemo(() => extractPlaceholders(bodyHtml || ''), [bodyHtml])

  const insertToken = useCallback((token: string) => {
    editor?.chain().focus().insertContent(`{{${token}}}`).run()
  }, [editor])

  const set = <K extends keyof Template>(key: K, value: Template[K]) => setForm(f => ({ ...f, [key]: value }))

  const save = async () => {
    if (!form.name.trim()) { toast('error', t('editor.name') + ' *'); return }
    setSaving(true)
    try {
      await saveTemplate({ ...form, id: isNew ? undefined : form.id, bodyHtml: editor?.getHTML() ?? bodyHtml })
      toast('success', t('editor.saved'))
      navigate('/templates')
    } catch (e) {
      toast('error', String(e))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="flex items-center gap-2 text-slate-500 py-20 justify-center"><Loader2 className="animate-spin" /> {t('common.loading')}</div>

  const toolbarBtn = (active: boolean) => clsx(
    'p-2 rounded-md transition-colors',
    active ? 'bg-brand-800 text-white' : 'text-slate-600 hover:bg-slate-200',
  )

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="sticky top-0 lg:top-4 z-20 -mx-4 sm:mx-0 px-4 sm:px-3 py-2 bg-slate-100/85 backdrop-blur rounded-none sm:rounded-xl border-b sm:border border-slate-200 flex items-center gap-2 flex-wrap">
        <Link to="/templates" className="btn-icon" aria-label={t('common.back')}><ArrowLeft size={18} /></Link>
        <div className="font-sans font-semibold text-brand-950 hidden sm:block">{isNew ? t('editor.newTitle') : t('editor.editTitle')}</div>
        <div className="ml-auto flex items-center gap-2">
          <LanguageChip language={form.language} />
          {missing.length > 0
            ? <span className="chip bg-red-100 text-red-700 border border-red-200"><AlertTriangle size={11} /> {t('editor.missingVars', { count: missing.length })}</span>
            : <span className="chip bg-emerald-100 text-emerald-700 border border-emerald-200"><CheckCircle2 size={11} /> {t('editor.allGood')}</span>}
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t('editor.save')}
          </button>
        </div>
      </div>

      <div className="xl:hidden flex rounded-xl border border-brand-100 bg-white/95 p-1 shadow-sm backdrop-blur">
        <button type="button" className={clsx('flex-1 rounded-lg px-3 py-2.5 text-xs font-semibold', mobilePane === 'edit' ? 'bg-brand-600 text-white' : 'text-slate-600')} onClick={() => setMobilePane('edit')}>{t('common.edit')}</button>
        <button type="button" className={clsx('flex-1 rounded-lg px-3 py-2.5 text-xs font-semibold', mobilePane === 'preview' ? 'bg-brand-600 text-white' : 'text-slate-600')} onClick={() => setMobilePane('preview')}>{t('common.preview')}</button>
      </div>

      <div className="grid xl:grid-cols-2 gap-5">
        {/* ===== Left: settings + editor ===== */}
        <div className={clsx('space-y-4 min-w-0', mobilePane !== 'edit' && 'hidden xl:block')}>
          <div className="card p-4 grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="tpl-name">{t('editor.name')} *</label>
              <input id="tpl-name" className="input font-semibold" value={form.name} placeholder={t('editor.namePlaceholder')} onChange={e => set('name', e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="tpl-lang">{t('editor.language')}</label>
              <select id="tpl-lang" className="input" value={form.language} onChange={e => set('language', e.target.value as LetterLanguage)}>
                <option value="en">English</option>
                <option value="mr">मराठी (Marathi)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>
            {form.language !== 'en' && <div>
              <label className="label" htmlFor="tpl-font">{t('editor.pdfFont')}</label>
              <select id="tpl-font" className="input" value={form.fontFamily} onChange={e => set('fontFamily', e.target.value as Template['fontFamily'])}>
                <option value="noto">{t('editor.fontNoto')}</option>
                <option value="tiro">{form.language === 'mr' ? 'Tiro Devanagari Marathi' : 'Tiro Devanagari Hindi'}</option>
              </select>
            </div>}
            <div>
              <label className="label" htmlFor="tpl-page">{t('editor.pageSize')}</label>
              <select id="tpl-page" className="input" value={form.pageSize} onChange={e => set('pageSize', e.target.value as 'A4' | 'LETTER')}>
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="LETTER">US Letter</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="tpl-pattern">{t('editor.filenamePattern')}</label>
              <input id="tpl-pattern" className="input font-mono text-[12px]" value={form.filenamePattern} onChange={e => set('filenamePattern', e.target.value)} />
              <p className="mt-1 text-[10.5px] text-slate-400 font-mono">{t('editor.filenameHint')}</p>
            </div>
            <div className="sm:col-span-2 rounded-xl border border-green-200 bg-green-50/50 p-4 space-y-3">
              <div className="flex items-center gap-2 font-semibold text-green-900">{t('whatsapp.settings')}</div>
              <div><label className="label" htmlFor="wa-col">{t('whatsapp.phoneColumn')}</label>
                <input id="wa-col" className="input" list="wa-columns" value={form.whatsappPhoneColumn} onChange={e => set('whatsappPhoneColumn', e.target.value)} placeholder="Phone" />
                <datalist id="wa-columns">{sampleCols.map(col => <option key={col} value={col} />)}</datalist>
                <p className="mt-1 text-xs text-slate-500">{t('whatsapp.phoneColumnHint')}</p></div>
              <div><label className="label" htmlFor="wa-tpl-message">{t('whatsapp.messageTemplate')}</label>
                <textarea id="wa-tpl-message" className="input min-h-28" rows={4} value={form.whatsappMessage} onChange={e => set('whatsappMessage', e.target.value)} />
                <p className="mt-1 text-xs text-slate-500">{t('whatsapp.placeholderHint')}</p></div>
            </div>
            <div className="sm:col-span-2">
              <label className="label">{t('editor.margins')}</label>
              <div className="grid grid-cols-4 gap-2">
                {(['marginTop', 'marginRight', 'marginBottom', 'marginLeft'] as const).map(k => (
                  <input key={k} type="number" min={0} max={60} step={1} className="input text-center" aria-label={k}
                    value={form[k]} onChange={e => set(k, Number(e.target.value) || 0)} />
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-slate-700 font-medium">
              <input type="checkbox" className="h-4 w-4 accent-brand-800" checked={form.showLetterhead} onChange={e => set('showLetterhead', e.target.checked)} />
              {t('editor.showLetterhead')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-slate-700 font-medium">
              <input type="checkbox" className="h-4 w-4 accent-brand-800" checked={form.pageNumbers} onChange={e => set('pageNumbers', e.target.checked)} />
              {t('editor.pageNumbers')}
            </label>
          </div>

          {/* Placeholder palette */}
          <div className="card p-4">
            <div className="label">{t('editor.placeholders')}</div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              <button className="chip bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200" onClick={() => insertToken('today')}><CalendarDays size={11} /> {`{{today}} · ${t('editor.placeholderToday')}`}</button>
              <button className="chip bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200" onClick={() => insertToken('company_name')}><Building2 size={11} /> {`{{company_name}} · ${t('editor.placeholderCompany')}`}</button>
              {sampleCols.map(col => (
                <button key={col} className="chip bg-brand-50 text-brand-800 border border-brand-200 hover:bg-brand-100 font-mono" onClick={() => insertToken(col)}>{`{{${col}}}`}</button>
              ))}
            </div>
          </div>

          {/* Signature images can be repeated or placed at different positions. */}
          <div className="card p-4">
            <div className="label flex items-center gap-1.5"><PenLine size={14} /> {t('editor.signatures')}</div>
            {signatures.length === 0
              ? <p className="text-xs text-slate-500">{t('editor.noSignatures')} <Link className="underline text-brand-700" to="/settings">{t('nav.settings')}</Link></p>
              : <div className="flex flex-wrap gap-2">{signatures.map(sign => (
                <button key={sign.id} type="button" className="inline-flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-2 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-100"
                  title={`${t('editor.insertSignature')}: ${sign.name}`}
                  onClick={() => insertToken(`signature:${sign.id}`)}>
                  {safeRasterDataUri(sign.dataUri) && <img src={safeRasterDataUri(sign.dataUri)!} alt="" className="w-10 h-6 object-contain bg-white" />} {sign.name}
                </button>
              ))}</div>}
            <p className="text-[11px] text-slate-500 mt-2">{t('editor.signatureTip')}</p>
          </div>

          {/* Toolbar + editor */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
              <button className={toolbarBtn(editor?.isActive('bold') ?? false)} onClick={() => editor?.chain().focus().toggleBold().run()} aria-label="Bold"><Bold size={16} /></button>
              <button className={toolbarBtn(editor?.isActive('italic') ?? false)} onClick={() => editor?.chain().focus().toggleItalic().run()} aria-label="Italic"><Italic size={16} /></button>
              <button className={toolbarBtn(editor?.isActive('underline') ?? false)} onClick={() => editor?.chain().focus().toggleUnderline().run()} aria-label="Underline"><UnderlineIcon size={16} /></button>
              <button className={toolbarBtn(editor?.isActive('strike') ?? false)} onClick={() => editor?.chain().focus().toggleStrike().run()} aria-label="Strike"><Strikethrough size={16} /></button>
              <span className="mx-1 h-5 w-px bg-slate-300" />
              <button className={toolbarBtn(editor?.isActive('heading', { level: 1 }) ?? false)} onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} aria-label="H1"><Heading1 size={16} /></button>
              <button className={toolbarBtn(editor?.isActive('heading', { level: 2 }) ?? false)} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} aria-label="H2"><Heading2 size={16} /></button>
              <button className={toolbarBtn(editor?.isActive('heading', { level: 3 }) ?? false)} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} aria-label="H3"><Heading3 size={16} /></button>
              <span className="mx-1 h-5 w-px bg-slate-300" />
              <button className={toolbarBtn(editor?.isActive({ textAlign: 'left' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('left').run()} aria-label="Align left"><AlignLeft size={16} /></button>
              <button className={toolbarBtn(editor?.isActive({ textAlign: 'center' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('center').run()} aria-label="Align center"><AlignCenter size={16} /></button>
              <button className={toolbarBtn(editor?.isActive({ textAlign: 'right' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('right').run()} aria-label="Align right"><AlignRight size={16} /></button>
              <span className="mx-1 h-5 w-px bg-slate-300" />
              <button className={toolbarBtn(editor?.isActive('bulletList') ?? false)} onClick={() => editor?.chain().focus().toggleBulletList().run()} aria-label="Bullet list"><List size={16} /></button>
              <button className={toolbarBtn(editor?.isActive('orderedList') ?? false)} onClick={() => editor?.chain().focus().toggleOrderedList().run()} aria-label="Numbered list"><ListOrdered size={16} /></button>
              <button className={toolbarBtn(false)} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()} aria-label="Insert table"><TableIcon size={16} /></button>
            </div>
            <EditorContent editor={editor} />
          </div>
        </div>

        {/* ===== Right: live preview ===== */}
        <div className={clsx('space-y-3 min-w-0', mobilePane !== 'preview' && 'hidden xl:block')}>
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-500">{t('common.preview')}</div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              {t('editor.sampleRow')}
              <select className="input !w-auto !py-1 text-xs" value={sampleIndex} onChange={e => setSampleIndex(Number(e.target.value))}>
                {sampleRows.slice(0, 10).map((r, i) => (
                  <option key={i} value={i}>{i === 0 ? t('editor.firstRow') : `#${i + 1}`} — {Object.values(r)[0] || `Row ${i + 1}`}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="xl:hidden text-[11px] text-slate-500">{t('editor.previewSwipe')}</p>
          <div className="overflow-auto rounded-xl bg-slate-300/60 p-3 sm:p-5 max-h-[80vh]">
            <div className="letter-sheet min-w-[540px] xl:min-w-0 bg-white shadow-xl mx-auto px-[18mm] py-[14mm] font-serif text-[12px] leading-6 text-slate-900" style={{ fontFamily: previewFont(form) }}>
              {form.showLetterhead && letterhead && (
                <div className="border-b-2 border-gold-500 pb-2 mb-4" style={{ textAlign: letterhead.alignment }}>
                  {safeRasterDataUri(letterhead.logoDataUri) && <img src={safeRasterDataUri(letterhead.logoDataUri)!} alt="logo" className="h-12 mb-1.5 inline-block" />}
                  {letterhead.companyName && <div className="text-[15px] font-bold tracking-wide text-brand-950">{letterhead.companyName}</div>}
                  {letterhead.address && <div className="text-[8.5px] text-slate-600 leading-tight">{letterhead.address}</div>}
                  <div className="text-[8.5px] text-slate-600">{[letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).join('  ·  ')}</div>
                </div>
              )}
              <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
              {form.pageNumbers && <div className="mt-6 text-center text-[9px] text-slate-400">— 1 / 1 —</div>}
            </div>
          </div>
          <div className="card p-4 space-y-2">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-500">{t('whatsapp.preview')}</div>
            <div className="text-xs text-slate-500">{t('whatsapp.phone')}: {columnValue(sampleRow, form.whatsappPhoneColumn) || '—'}</div>
            <div className="whitespace-pre-wrap break-words text-sm text-slate-800">{waPreview.text || '—'}</div>
            {waPreview.missing.length > 0 && <p className="text-xs text-red-700">{t('whatsapp.missingFields', { fields: waPreview.missing.join(', ') })}</p>}
          </div>
          {usedPlaceholders.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {usedPlaceholders.map(p => {
                const isMissing = missing.some(m => m.toLowerCase() === p.toLowerCase())
                return <span key={p} className={clsx('chip font-mono', isMissing ? 'bg-red-100 text-red-700 border border-red-300' : 'bg-slate-100 text-slate-600 border border-slate-200')}>{p.startsWith('signature:') ? `✍ ${signatures.find(s => s.id === p.slice(10))?.name ?? p}` : `{{${p}}}`}</span>
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
