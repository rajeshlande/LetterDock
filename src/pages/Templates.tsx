import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FileText, Plus, Star, Trash2, Sparkles, PencilLine, Download, UploadCloud, Loader2 } from 'lucide-react'
import { listTemplates, deleteTemplate, setDefaultTemplate, saveTemplate } from '@/db'
import type { Template } from '@/types'
import LanguageChip from '@/components/LanguageChip'
import { formatWhen } from '@/lib/format'
import { useToasts } from '@/store'
import i18n from '@/i18n'
import { downloadJson, makeTemplatePackage, MAX_PORTABLE_FILE_BYTES, parseTemplatePackage } from '@/lib/portable'

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()

export default function Templates() {
  const { t } = useTranslation()
  const toast = useToasts(s => s.push)
  const navigate = useNavigate()
  const [templates, setTemplates] = useState<Template[]>([])
  const [importing, setImporting] = useState(false)
  const importRef = useRef<HTMLInputElement>(null)

  const refresh = async () => {
    try { setTemplates(await listTemplates()) }
    catch (error) { toast('error', String(error)) }
  }

  const exportOne = (template: Template) => {
    downloadJson(makeTemplatePackage([template], false), `${template.name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '') || 'template'}.letterdock-template.json`)
  }

  const exportLibrary = () => {
    if (templates.length === 0) return
    downloadJson(makeTemplatePackage(templates, true), 'letterdock-template-library.json')
  }

  const importTemplates = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > MAX_PORTABLE_FILE_BYTES) { toast('error', t('templates.packageTooLarge')); return }
    setImporting(true)
    try {
      const imported = parseTemplatePackage(await file.text())
      for (const template of imported) await saveTemplate({ ...template, id: undefined, isDefault: false, createdAt: '', updatedAt: '' })
      await refresh()
      toast('success', t('templates.imported', { count: imported.length }))
    } catch (error) { toast('error', `${t('templates.importFailed')}: ${String(error)}`) }
    finally { setImporting(false) }
  }
  // eslint-disable-next-line react/set-state-in-effect, react-hooks/exhaustive-deps -- hydrate the template list from IndexedDB on mount
  useEffect(() => { void refresh() }, [])

  const remove = async (tpl: Template) => {
    if (!window.confirm(t('common.confirmDelete'))) return
    await deleteTemplate(tpl.id)
    toast('info', tpl.name)
    refresh()
  }

  const makeDefault = async (tpl: Template) => {
    await setDefaultTemplate(tpl.id)
    refresh()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-.035em] text-brand-950">{t('templates.title')}</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t('templates.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={exportLibrary} disabled={templates.length === 0}><Download size={16} />{t('templates.exportAll')}</button>
          <label className={`btn-raised cursor-pointer ${importing ? 'pointer-events-none opacity-60' : ''}`}>
            {importing ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}{t('templates.import')}
            <input ref={importRef} type="file" accept=".json,application/json" className="sr-only" onChange={importTemplates} disabled={importing} aria-label={t('templates.import')} />
          </label>
          <Link to="/templates/new" className="btn-primary"><Plus size={17} /> {t('templates.new')}</Link>
        </div>
      </div>

      {templates.length === 0 ? (
        <div className="card p-10 text-center text-slate-500">{t('templates.noTemplates')}</div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {templates.map(tpl => (
            <div key={tpl.id} className="card overflow-hidden flex flex-col hover:shadow-lg hover:-translate-y-0.5 transition-all">
              <button onClick={() => navigate(`/templates/${tpl.id}`)} className="text-left p-5 pb-4 flex-1 group">
                <div className="flex items-center gap-2 flex-wrap">
                  <LanguageChip language={tpl.language} />
                  {tpl.isDefault && <span className="chip bg-gold-400/20 text-gold-600 border border-gold-400/50"><Star size={11} className="fill-gold-500 text-gold-500" /> {t('templates.defaultBadge')}</span>}
                </div>
                <div className="mt-3 flex items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-800 border border-brand-100"><FileText size={20} /></div>
                  <div className="min-w-0">
                    <h2 className="font-sans font-semibold text-brand-950 leading-snug group-hover:text-brand-700 transition-colors">{tpl.name}</h2>
                    <div className="mt-0.5 text-[11px] text-slate-400">{t('templates.updated', { when: formatWhen(tpl.updatedAt, i18n.language) })}</div>
                  </div>
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-slate-500 line-clamp-3 font-serif border-t border-dashed border-slate-200 pt-3">{stripHtml(tpl.bodyHtml).slice(0, 220)}</p>
              </button>
              <div className="flex items-center gap-1 border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                <button className="btn-icon" title={t('templates.editTemplate')} aria-label={`${t('templates.editTemplate')} ${tpl.name}`} onClick={() => navigate(`/templates/${tpl.id}`)}><PencilLine size={16} /></button>
                <button className="btn-icon" title={t('templates.exportOne')} aria-label={`${t('templates.exportOne')} ${tpl.name}`} onClick={() => exportOne(tpl)}><Download size={16} /></button>
                <button className="btn-icon" title={t('templates.setDefault')} onClick={() => makeDefault(tpl)}><Star size={16} className={tpl.isDefault ? 'fill-gold-500 text-gold-500' : ''} /></button>
                <button className="btn-icon hover:!text-red-600" title={t('common.delete')} onClick={() => remove(tpl)}><Trash2 size={16} /></button>
                <button className="ml-auto inline-flex items-center gap-1.5 text-xs font-bold text-brand-800 hover:text-brand-950 px-2 py-1.5" onClick={() => navigate('/generate', { state: { templateId: tpl.id } })}>
                  <Sparkles size={13} /> {t('nav.generate')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
