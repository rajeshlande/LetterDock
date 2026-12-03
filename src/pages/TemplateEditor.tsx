import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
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
import { TextStyleKit } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import Image from '@tiptap/extension-image'
import CharacterCount from '@tiptap/extension-character-count'
import Typography from '@tiptap/extension-typography'
import FindAndReplace from '@tiptap/extension-find-and-replace'
import {
  ArrowLeft, Save, Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  AlignLeft, AlignCenter, AlignRight, AlignJustify, List, ListOrdered, Heading1, Heading2, Heading3,
  Table as TableIcon, CalendarDays, Building2, AlertTriangle, CheckCircle2, Loader2, PenLine,
  Undo2, Redo2, Highlighter, Subscript as SubscriptIcon, Superscript as SuperscriptIcon,
  Link as LinkIcon, Unlink, Image as ImageIcon, Search, Quote, Code2, Minus, X, Rows3, Columns3, FileText,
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
import { generateLetterPdf } from '@/lib/pdf'
import { exportTemplateAsDocx, DOCX_MIME } from '@/lib/docx'
import { base64ToUint8 } from '@/lib/format'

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
  const [searchTerm, setSearchTerm] = useState('')
  const [replaceTerm, setReplaceTerm] = useState('')
  const [mediaMessage, setMediaMessage] = useState('')
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null)
  const [pdfPreviewBusy, setPdfPreviewBusy] = useState(false)
  const [exportingDocx, setExportingDocx] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl) }, [pdfPreviewUrl])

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
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, linkOnPaste: true, HTMLAttributes: { rel: 'noopener noreferrer' } },
      }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      Subscript,
      Superscript,
      Image.configure({ allowBase64: true, resize: { enabled: true } }),
      CharacterCount.configure({ wordCounter: text => text.trim().split(/\s+/).filter(Boolean).length }),
      Typography,
      FindAndReplace,
      Placeholder.configure({ placeholder: 'Write your letter…' }),
      Table.configure({ resizable: true }),
      TableRow, TableHeader, TableCell,
    ],
    content: bodyHtml || '<p></p>',
    editorProps: {
      attributes: { class: 'tiptap font-serif' },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
          event.preventDefault()
          searchInputRef.current?.focus()
          return true
        }
        return false
      },
    },
    onUpdate: ({ editor }) => { setBodyHtml(sanitizeLetterHtml(editor.getHTML())); setPdfPreviewUrl(null) },

  })

  // Push loaded body HTML into the editor once available (edit mode)
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => {
    if (editor && !editor.isDestroyed && bodyHtml && !hydrated) {
      editor.commands.setContent(bodyHtml)
      setHydrated(true)
    }
  }, [editor, bodyHtml, hydrated])

  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.commands.setSearchTerm(searchTerm)
    editor.commands.setReplaceTerm(replaceTerm)
  }, [editor, searchTerm, replaceTerm])

  const onImageSelected = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !editor) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 700 * 1024) {
      setMediaMessage('Choose a PNG, JPEG, or WebP image under 700 KB.')
      return
    }
    const reader = new FileReader()
    reader.onerror = () => setMediaMessage('Could not read this image file.')
    reader.onload = () => {
      const dataUri = typeof reader.result === 'string' ? safeRasterDataUri(reader.result) : null
      if (!dataUri) { setMediaMessage('This image could not be safely embedded.'); return }
      editor.chain().focus().setImage({ src: dataUri, alt: file.name }).run()
      setMediaMessage('Image added to the template.')
    }
    reader.readAsDataURL(file)
  }, [editor])

  const insertLink = useCallback(() => {
    if (!editor) return
    const href = window.prompt('Enter a link (https://, mailto:, or tel:)')?.trim()
    if (!href) return
    if (!/^(?:https?:\/\/|mailto:|tel:)[^\s<>]*$/i.test(href)) {
      setMediaMessage('Only http, https, mailto, and tel links are allowed.')
      return
    }
    editor.chain().focus().setLink({ href }).run()
  }, [editor])

  const sampleRow = sampleRows[Math.min(sampleIndex, sampleRows.length - 1)] ?? SAMPLE_ROWS[0]
  const ctx = useMemo(() => ({ language: form.language, companyName: letterhead?.companyName ?? '', signatures }), [form.language, letterhead, signatures])

  const { html: previewHtml, missing } = useMemo(
    () => mergeTemplatePreview(bodyHtml || '', sampleRow, ctx),
    [bodyHtml, sampleRow, ctx],
  )
  const waPreview = useMemo(() => mergeWhatsAppMessage(form, sampleRow, ctx.companyName), [form, sampleRow, ctx.companyName])
  const usedPlaceholders = useMemo(() => extractPlaceholders(bodyHtml || ''), [bodyHtml])
  const previewLogo = safeRasterDataUri(letterhead?.logoDataUri ?? '')
  const previewHasLetterhead = Boolean(form.showLetterhead && letterhead && (letterhead.companyName || letterhead.address || previewLogo))
  const previewTopMargin = previewHasLetterhead ? Math.max(form.marginTop, 76 * 25.4 / 72) : form.marginTop

  const insertToken = useCallback((token: string) => {
    editor?.chain().focus().insertContent(`{{${token}}}`).run()
  }, [editor])

  const set = <K extends keyof Template>(key: K, value: Template[K]) => {
    setPdfPreviewUrl(null)
    setForm(f => ({ ...f, [key]: value }))
  }

  const renderPdfPreview = async () => {
    if (!letterhead || pdfPreviewBusy) return
    setPdfPreviewBusy(true)
    try {
      const output = await generateLetterPdf({ template: { ...form, bodyHtml: editor?.getHTML() ?? bodyHtml }, row: sampleRow, letterhead })
      const bytes = base64ToUint8(output.base64)
      const url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }))
      setPdfPreviewUrl(url)
    } catch (error) {
      toast('error', error instanceof Error ? error.message : String(error))
    } finally {
      setPdfPreviewBusy(false)
    }
  }

  const exportDocx = async () => {
    setExportingDocx(true)
    try {
      const result = await exportTemplateAsDocx(editor?.getHTML() ?? bodyHtml, form, letterhead)
      const url = URL.createObjectURL(new Blob([result.blob], { type: DOCX_MIME }))
      const link = document.createElement('a')
      link.href = url
      link.download = result.filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (error) {
      toast('error', error instanceof Error ? error.message : String(error))
    } finally {
      setExportingDocx(false)
    }
  }

  const save = async () => {
    if (!form.name.trim()) { toast('error', t('editor.name') + ' *'); return }
    setSaving(true)
    try {
      await saveTemplate({ ...form, id: isNew ? undefined : form.id, bodyHtml: sanitizeLetterHtml(editor?.getHTML() ?? bodyHtml) })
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
          <button type="button" className="btn-secondary" aria-label={t('editor.exportDocx')} onClick={exportDocx} disabled={exportingDocx}>
            {exportingDocx ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
            <span className="hidden sm:inline">{exportingDocx ? t('editor.exportingDocx') : t('editor.exportDocx')}</span>
          </button>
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

          <p className="text-xs text-slate-500">{t('editor.tiptapHint')}</p>
          {/* Tiptap toolbar: letter-focused tools, extension features and accessible controls. */}
          <div className="card overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 p-2 space-y-2">
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().undo().run()} aria-label="Undo" title="Undo (Ctrl/Cmd+Z)"><Undo2 size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().redo().run()} aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)"><Redo2 size={16} /></button>
                <span className="mx-1 h-5 w-px bg-slate-300" />
                <button type="button" className={toolbarBtn(editor?.isActive('bold') ?? false)} onClick={() => editor?.chain().focus().toggleBold().run()} aria-label="Bold" title="Bold (Ctrl/Cmd+B)"><Bold size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('italic') ?? false)} onClick={() => editor?.chain().focus().toggleItalic().run()} aria-label="Italic" title="Italic (Ctrl/Cmd+I)"><Italic size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('underline') ?? false)} onClick={() => editor?.chain().focus().toggleUnderline().run()} aria-label="Underline" title="Underline (Ctrl/Cmd+U)"><UnderlineIcon size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('strike') ?? false)} onClick={() => editor?.chain().focus().toggleStrike().run()} aria-label="Strikethrough" title="Strikethrough"><Strikethrough size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('highlight') ?? false)} onClick={() => editor?.chain().focus().toggleHighlight().run()} aria-label="Highlight" title="Highlight"><Highlighter size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('subscript') ?? false)} onClick={() => editor?.chain().focus().toggleSubscript().run()} aria-label="Subscript" title="Subscript"><SubscriptIcon size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('superscript') ?? false)} onClick={() => editor?.chain().focus().toggleSuperscript().run()} aria-label="Superscript" title="Superscript"><SuperscriptIcon size={16} /></button>
                <span className="mx-1 h-5 w-px bg-slate-300" />
                <select className="input !w-auto !py-1 text-xs" aria-label="Font family" defaultValue="" onChange={e => { if (e.target.value) editor?.chain().focus().setFontFamily(e.target.value).run(); e.target.value = '' }}>
                  <option value="">Font</option><option value="Arial">Arial</option><option value="Georgia">Georgia</option><option value="Times New Roman">Times New Roman</option><option value="Verdana">Verdana</option><option value="Noto Sans Devanagari">Noto Sans Devanagari</option><option value="Tiro Devanagari Marathi">Tiro Devanagari</option>
                </select>
                <select className="input !w-auto !py-1 text-xs" aria-label="Font size" defaultValue="" onChange={e => { if (e.target.value) editor?.chain().focus().setFontSize(e.target.value).run(); e.target.value = '' }}>
                  <option value="">Size</option>{[10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48].map(size => <option key={size} value={`${size}px`}>{size}px</option>)}
                </select>
                <select className="input !w-auto !py-1 text-xs" aria-label="Line height" defaultValue="" onChange={e => { if (e.target.value) editor?.chain().focus().setLineHeight(e.target.value).run(); e.target.value = '' }}>
                  <option value="">Line spacing</option><option value="1">Single</option><option value="1.15">1.15</option><option value="1.5">1.5</option><option value="2">Double</option>
                </select>
                <label className="inline-flex items-center gap-1 rounded-md p-1.5 text-xs text-slate-600 hover:bg-slate-200" title="Text color">A <input aria-label="Text color" type="color" className="h-6 w-7 cursor-pointer border-0 bg-transparent p-0" defaultValue="#1f2937" onChange={e => editor?.chain().focus().setColor(e.target.value).run()} /></label>
                <label className="inline-flex items-center gap-1 rounded-md p-1.5 text-xs text-slate-600 hover:bg-slate-200" title="Text highlight color"><Highlighter size={14} /><input aria-label="Text highlight color" type="color" className="h-6 w-7 cursor-pointer border-0 bg-transparent p-0" defaultValue="#fff59d" onChange={e => editor?.chain().focus().setBackgroundColor(e.target.value).run()} /></label>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" className={toolbarBtn(editor?.isActive('heading', { level: 1 }) ?? false)} onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} aria-label="Heading 1"><Heading1 size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('heading', { level: 2 }) ?? false)} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} aria-label="Heading 2"><Heading2 size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('heading', { level: 3 }) ?? false)} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} aria-label="Heading 3"><Heading3 size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('bulletList') ?? false)} onClick={() => editor?.chain().focus().toggleBulletList().run()} aria-label="Bullet list"><List size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('orderedList') ?? false)} onClick={() => editor?.chain().focus().toggleOrderedList().run()} aria-label="Numbered list"><ListOrdered size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('blockquote') ?? false)} onClick={() => editor?.chain().focus().toggleBlockquote().run()} aria-label="Block quote"><Quote size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive('codeBlock') ?? false)} onClick={() => editor?.chain().focus().toggleCodeBlock().run()} aria-label="Code block"><Code2 size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().setHorizontalRule().run()} aria-label="Horizontal rule" title="Horizontal rule"><Minus size={16} /></button>
                <span className="mx-1 h-5 w-px bg-slate-300" />
                <button type="button" className={toolbarBtn(editor?.isActive({ textAlign: 'left' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('left').run()} aria-label="Align left"><AlignLeft size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive({ textAlign: 'center' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('center').run()} aria-label="Align center"><AlignCenter size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive({ textAlign: 'right' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('right').run()} aria-label="Align right"><AlignRight size={16} /></button>
                <button type="button" className={toolbarBtn(editor?.isActive({ textAlign: 'justify' }) ?? false)} onClick={() => editor?.chain().focus().setTextAlign('justify').run()} aria-label="Justify"><AlignJustify size={16} /></button>
                <span className="mx-1 h-5 w-px bg-slate-300" />
                <button type="button" className={toolbarBtn(editor?.isActive('link') ?? false)} onClick={insertLink} aria-label="Add link" title="Add or edit link"><LinkIcon size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().unsetLink().run()} aria-label="Remove link"><Unlink size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => imageInputRef.current?.click()} aria-label="Insert image" title="Insert safe raster image"><ImageIcon size={16} /></button>
                <input ref={imageInputRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={onImageSelected} />
                <span className="mx-1 h-5 w-px bg-slate-300" />
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()} aria-label="Insert table"><TableIcon size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().addRowAfter().run()} aria-label="Add table row" title="Add row after" disabled={!editor?.isActive('table')}><Rows3 size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().addColumnAfter().run()} aria-label="Add table column" title="Add column after" disabled={!editor?.isActive('table')}><Columns3 size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => editor?.chain().focus().deleteTable().run()} aria-label="Delete table" title="Delete table" disabled={!editor?.isActive('table')}><X size={16} /></button>
                <button type="button" className={toolbarBtn(false)} onClick={() => searchInputRef.current?.focus()} aria-label="Search and replace" title="Search and replace"><Search size={16} /></button>
              </div>
            </div>
            <div className="px-3 pt-3">
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2" role="search" aria-label="Find and replace in letter">
                <Search size={15} className="text-slate-500" />
                <input ref={searchInputRef} className="input !w-32 !py-1 text-xs" aria-label="Find text" placeholder="Find…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) editor?.commands.goToPreviousResult(); else editor?.commands.goToNextResult() } if (e.key === 'Escape') { setSearchTerm(''); editor?.commands.clearSearch(); e.currentTarget.blur() } }} />
                <input className="input !w-32 !py-1 text-xs" aria-label="Replace with" placeholder="Replace with…" value={replaceTerm} onChange={e => setReplaceTerm(e.target.value)} />
                <button type="button" className="btn-secondary !px-2 !py-1 text-xs" onClick={() => editor?.commands.replace()} disabled={!searchTerm}>Replace</button>
                <button type="button" className="btn-secondary !px-2 !py-1 text-xs" onClick={() => editor?.commands.replaceAll()} disabled={!searchTerm}>Replace all</button>
                <button type="button" className="btn-icon !p-1" onClick={() => { setSearchTerm(''); setReplaceTerm(''); editor?.commands.clearSearch() }} aria-label="Clear search"><X size={14} /></button>
              </div>
              {mediaMessage && <p className="mt-2 text-xs text-slate-600" role="status">{mediaMessage}</p>}
            </div>
            <EditorContent editor={editor} />
            {editor && <div className="border-t border-slate-200 px-3 py-2 text-right text-[11px] text-slate-500" aria-live="polite">{editor.storage.characterCount.words()} words · {editor.storage.characterCount.characters()} characters</div>}
          </div>
        </div>

        {/* ===== Right: live preview ===== */}
        <div className={clsx('space-y-3 min-w-0', mobilePane !== 'preview' && 'hidden xl:block')}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold uppercase tracking-widest text-slate-500">{t('common.preview')}</div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn-secondary !px-2 !py-1 text-xs" onClick={renderPdfPreview} disabled={!letterhead || pdfPreviewBusy}>
                {pdfPreviewBusy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
                {pdfPreviewBusy ? t('editor.renderingPdfPreview') : t('editor.renderPdfPreview')}
              </button>
              <label className="flex items-center gap-2 text-xs text-slate-600">
                {t('editor.sampleRow')}
                <select className="input !w-auto !py-1 text-xs" value={sampleIndex} onChange={e => { setPdfPreviewUrl(null); setSampleIndex(Number(e.target.value)) }}>
                  {sampleRows.slice(0, 10).map((r, i) => (
                    <option key={i} value={i}>{i === 0 ? t('editor.firstRow') : `#${i + 1}`} — {Object.values(r)[0] || `Row ${i + 1}`}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <p className="xl:hidden text-[11px] text-slate-500">{t('editor.previewSwipe')}</p>
          <div className="overflow-auto rounded-xl bg-slate-300/60 p-3 sm:p-5 max-h-[80vh]">
            <div
              className="letter-sheet min-w-[540px] xl:min-w-0 bg-white shadow-xl mx-auto font-serif text-slate-900 relative"
              data-page-size={form.pageSize}
              data-preview-top-margin-mm={previewTopMargin.toFixed(2)}
              style={{
                width: `${form.pageSize === 'A4' ? 210 : 215.9}mm`,
                minHeight: `${form.pageSize === 'A4' ? 297 : 279.4}mm`,
                boxSizing: 'border-box',
                paddingTop: `${previewTopMargin}mm`, paddingRight: `${form.marginRight}mm`,
                paddingBottom: `${form.marginBottom}mm`, paddingLeft: `${form.marginLeft}mm`,
                fontFamily: previewFont(form), fontSize: '11.5pt', lineHeight: 1.35,
              }}
            >
              {previewHasLetterhead && letterhead && <div
                className="absolute border-b"
                style={{
                  top: '4.23mm', left: `${form.marginLeft}mm`, right: `${form.marginRight}mm`,
                  paddingBottom: '2mm', borderColor: '#b8860b', textAlign: letterhead.alignment,
                }}
              >
                {previewLogo && <img src={previewLogo} alt="logo" style={{ width: '19.05mm', height: 'auto', margin: '0 auto 0.7mm' }} />}
                {letterhead.companyName && <div style={{ fontSize: '15pt', fontWeight: 700, color: '#182a45' }}>{letterhead.companyName}</div>}
                {letterhead.address && <div style={{ fontSize: '8.5pt', lineHeight: 1.25, color: '#475569', marginTop: '0.7mm' }}>{letterhead.address}</div>}
                {[letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).length > 0 && <div style={{ fontSize: '8.5pt', lineHeight: 1.25, color: '#475569', marginTop: '0.35mm' }}>{[letterhead.phone, letterhead.email, letterhead.website].filter(Boolean).join('   ·   ')}</div>}
              </div>}
              <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
              {form.pageNumbers && <div className="absolute inset-x-0 text-center text-slate-400" style={{ bottom: `${form.marginBottom}mm`, fontSize: '8pt' }}>— 1 / 1 —</div>}
            </div>
          </div>
          {pdfPreviewUrl && <section className="card overflow-hidden" aria-labelledby="pdf-page-preview-title">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h3 id="pdf-page-preview-title" className="text-sm font-semibold text-slate-800">{t('editor.pdfPagesTitle')}</h3>
                <p className="text-xs text-slate-500">{t('editor.pdfPagesHint')}</p>
              </div>
              <a className="btn-ghost text-xs" href={pdfPreviewUrl} target="_blank" rel="noreferrer">{t('editor.openPdfPreview')}</a>
            </div>
            <iframe title={t('editor.pdfPagesTitle')} src={pdfPreviewUrl} className="h-[70vh] min-h-[480px] w-full bg-slate-100" />
          </section>}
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
