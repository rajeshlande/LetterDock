import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Settings as SettingsIcon, Building2, Phone, Mail, Globe2, Image as ImageIcon,
  Trash2, Save, Loader2, ShieldAlert, Info, PenLine, AlignLeft, AlignCenter, AlignRight, Smartphone, Download, UploadCloud, DatabaseBackup, FileCheck2,
} from 'lucide-react'
import i18n from '@/i18n'
import { getSettings, setSettings, wipeAll, listSignatures, addSignature, deleteSignature } from '@/db'
import { useToasts } from '@/store'
import clsx from '@/components/clsx'
import type { Signature, LetterheadAlignment } from '@/types'
import { canInstall, promptInstall, subscribeInstall } from '@/lib/install'
import { downloadBackup, exportBackup, parseBackup, restoreBackup } from '@/lib/backup'
import type { BackupFile, RestoreMode } from '@/lib/backup'
import { safeRasterDataUri } from '@/lib/letterHtml'
import { downloadJson, makeLetterheadPackage, MAX_PORTABLE_FILE_BYTES, parseLetterheadPackage } from '@/lib/portable'

export default function SettingsPage() {
  const { t } = useTranslation()
  const toast = useToasts(s => s.push)
  const [form, setForm] = useState({
    company_name: '', company_address: '', company_phone: '', company_email: '', company_website: '',
    logo_data_uri: '', company_alignment: 'left' as LetterheadAlignment,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [installAvailable, setInstallAvailable] = useState(canInstall())
  useEffect(() => subscribeInstall(() => setInstallAvailable(canInstall())), [])
  const [signatures, setSignatures] = useState<Signature[]>([])
  const [signatureName, setSignatureName] = useState('')
  const [uploadingSignature, setUploadingSignature] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [restoreFile, setRestoreFile] = useState<BackupFile | null>(null)
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('replace')
  const [restoreConfirmed, setRestoreConfirmed] = useState(false)
  const [letterheadBusy, setLetterheadBusy] = useState(false)
  const letterheadImportRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listSignatures().then(setSignatures).catch(e => toast('error', String(e)))
    getSettings().then(s => {
      setForm({
        company_name: s.company_name ?? '', company_address: s.company_address ?? '',
        company_phone: s.company_phone ?? '', company_email: s.company_email ?? '',
        company_website: s.company_website ?? '', logo_data_uri: s.logo_data_uri ?? '',
        company_alignment: (['left', 'center', 'right'].includes(s.company_alignment) ? s.company_alignment : 'left') as LetterheadAlignment,
      })
      setLoading(false)
    }).catch(e => { toast('error', String(e)); setLoading(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const onLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { toast('error', t('settings.logoFormat')); return }
    if (file.size > 700 * 1024) { toast('error', t('settings.logoSize')); return }
    const reader = new FileReader()
    reader.onload = () => {
      const src = safeRasterDataUri(String(reader.result))
      if (src) setForm(f => ({ ...f, logo_data_uri: src }))
      else toast('error', t('settings.logoFormat'))
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  const onSignature = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type)) { toast('error', t('settings.signatureFormat')); return }
    if (file.size > 700 * 1024) { toast('error', t('settings.signatureSize')); return }
    const name = signatureName.trim() || file.name.replace(/\.[^.]+$/, '')
    setUploadingSignature(true)
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      if (!safeRasterDataUri(dataUri)) throw new Error(t('settings.signatureFormat'))
      const added = await addSignature(name, dataUri)
      setSignatures(v => [...v, added])
      setSignatureName('')
      toast('success', t('settings.signatureAdded'))
    } catch (err) { toast('error', String(err)) }
    finally { setUploadingSignature(false) }
  }

  const removeSignature = async (id: string) => {
    if (!window.confirm(t('settings.signatureDeleteConfirm'))) return
    try {
      await deleteSignature(id)
      setSignatures(v => v.filter(s => s.id !== id))
    } catch (err) { toast('error', String(err)) }
  }

  const save = async () => {
    setSaving(true)
    try {
      await setSettings(form)
      toast('success', t('settings.saved'))
    } catch (e) {
      toast('error', String(e))
    } finally {
      setSaving(false)
    }
  }

  const exportLetterhead = () => {
    const letterhead = {
      companyName: form.company_name, address: form.company_address, phone: form.company_phone,
      email: form.company_email, website: form.company_website, logoDataUri: form.logo_data_uri,
      alignment: form.company_alignment,
    }
    downloadJson(makeLetterheadPackage(letterhead, signatures), 'letterdock-letterhead.json')
    toast('success', t('settings.letterheadExported'))
  }

  const importLetterhead = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > MAX_PORTABLE_FILE_BYTES) { toast('error', t('settings.letterheadFileTooLarge')); return }
    if (!window.confirm(t('settings.letterheadImportConfirm'))) return
    setLetterheadBusy(true)
    try {
      const pack = parseLetterheadPackage(await file.text())
      const nextForm = {
        company_name: pack.letterhead.companyName, company_address: pack.letterhead.address,
        company_phone: pack.letterhead.phone, company_email: pack.letterhead.email,
        company_website: pack.letterhead.website, logo_data_uri: pack.letterhead.logoDataUri,
        company_alignment: pack.letterhead.alignment,
      }
      await setSettings(nextForm)
      setForm(nextForm)
      const known = new Set(signatures.map(sign => `${sign.name}\\0${sign.dataUri}`))
      const missing = pack.signatures.filter(sign => {
        const key = `${sign.name}\\0${sign.dataUri}`
        if (known.has(key)) return false
        known.add(key)
        return true
      })
      const added: Signature[] = []
      for (const sign of missing) added.push(await addSignature(sign.name, sign.dataUri))
      if (added.length) setSignatures(current => [...current, ...added])
      toast('success', t('settings.letterheadImported', { count: added.length }))
    } catch (error) { toast('error', `${t('settings.letterheadImportFailed')}: ${String(error)}`) }
    finally { setLetterheadBusy(false) }
  }

  const createBackup = async () => {
    setBackupBusy(true)
    try { downloadBackup(await exportBackup()); toast('success', t('backup.exported')) }
    catch (err) { toast('error', String(err)) }
    finally { setBackupBusy(false) }
  }

  const pickBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    setRestoreFile(null); setRestoreConfirmed(false)
    if (!file) return
    if (file.size > 250 * 1024 * 1024) { toast('error', t('backup.tooLarge')); return }
    setBackupBusy(true)
    try { setRestoreFile(await parseBackup(await file.text())) }
    catch (err) { toast('error', `${t('backup.invalid')}: ${String(err)}`) }
    finally { setBackupBusy(false) }
  }

  const applyRestore = async () => {
    if (!restoreFile || !restoreConfirmed) return
    if (!window.confirm(t(restoreMode === 'replace' ? 'backup.replaceConfirm' : 'backup.mergeConfirm'))) return
    setBackupBusy(true)
    try { await restoreBackup(restoreFile, restoreMode); window.location.reload() }
    catch (err) { toast('error', String(err)); setBackupBusy(false) }
  }

  const wipe = async () => {
    const answer = window.prompt(t('settings.wipeConfirm'))
    if (answer !== 'DELETE') return
    await wipeAll()
    window.location.reload()
  }

  const changeLang = (lng: string) => {
    i18n.changeLanguage(lng)
    document.documentElement.lang = lng
    setSettings({ ui_language: lng }).catch(() => {})
  }

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-slate-400" size={28} /></div>

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-.035em] text-brand-950 flex items-center gap-2"><SettingsIcon className="text-gold-500" /> {t('settings.title')}</h1>
        <p className="mt-1 text-sm text-slate-600">{t('settings.subtitle')}</p>
      </div>

      {/* Letterhead */}
      <section className="card p-6">
        <h2 className="font-bold text-brand-900 flex items-center gap-2"><Building2 size={18} className="text-gold-500" /> {t('settings.letterhead')}</h2>
        <p className="mt-1 text-xs text-slate-500">{t('settings.portableHint')}</p>
        <div className="mt-4 grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="co-name">{t('settings.companyName')}</label>
            <input id="co-name" className="input font-semibold" value={form.company_name} onChange={set('company_name')} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="co-addr">{t('settings.address')}</label>
            <textarea id="co-addr" rows={2} className="input" value={form.company_address} onChange={set('company_address')} />
          </div>
          <div>
            <label className="label" htmlFor="co-phone">{t('settings.phone')}</label>
            <div className="relative"><Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input id="co-phone" className="input !pl-9" value={form.company_phone} onChange={set('company_phone')} /></div>
          </div>
          <div>
            <label className="label" htmlFor="co-email">{t('settings.email')}</label>
            <div className="relative"><Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input id="co-email" className="input !pl-9" value={form.company_email} onChange={set('company_email')} /></div>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="co-web">{t('settings.website')}</label>
            <div className="relative"><Globe2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input id="co-web" className="input !pl-9" value={form.company_website} onChange={set('company_website')} /></div>
          </div>
        </div>

        {/* Letterhead layout applies to logo and all contact text, not the divider. */}
        <div className="mt-5">
          <span className="label" id="letterhead-alignment-label">{t('settings.letterheadAlignment')}</span>
          <div role="group" aria-labelledby="letterhead-alignment-label" className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 border border-slate-200">
            {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([value, Icon]) => (
              <button key={value} type="button" aria-pressed={form.company_alignment === value}
                className={clsx('btn !px-3 !py-2 text-xs', form.company_alignment === value ? 'bg-brand-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white')}
                onClick={() => setForm(f => ({ ...f, company_alignment: value }))}>
                <Icon size={15} /> {t(`settings.align${value.charAt(0).toUpperCase()}${value.slice(1)}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Logo */}
        <div className="mt-5">
          <span className="label">{t('settings.logo')}</span>
          <div className="flex items-center gap-4 flex-wrap">
            <div className={clsx('flex h-20 w-40 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 overflow-hidden', safeRasterDataUri(form.logo_data_uri) && 'border-transparent bg-white shadow-inner')}>
              {safeRasterDataUri(form.logo_data_uri)
                ? <img src={safeRasterDataUri(form.logo_data_uri)!} alt="logo" className="max-h-16 max-w-[9rem] object-contain" />
                : <ImageIcon size={26} className="text-slate-300" />}
            </div>
            <div className="flex flex-col gap-2">
              <label className="btn-ghost text-xs cursor-pointer">
                {t('settings.uploadLogo')}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onLogo} />
              </label>
              {form.logo_data_uri && <button className="text-xs font-semibold text-red-600 hover:text-red-800 inline-flex items-center gap-1" onClick={() => setForm(f => ({ ...f, logo_data_uri: '' }))}><Trash2 size={12} /> {t('settings.removeLogo')}</button>}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={exportLetterhead} disabled={letterheadBusy}><Download size={15} />{t('settings.exportLetterhead')}</button>
          <label className={clsx('btn-raised cursor-pointer', letterheadBusy && 'pointer-events-none opacity-60')}>
            {letterheadBusy ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}{t('settings.importLetterhead')}
            <input ref={letterheadImportRef} type="file" accept=".json,application/json" className="sr-only" onChange={importLetterhead} disabled={letterheadBusy} aria-label={t('settings.importLetterhead')} />
          </label>
          <button className="btn-primary" onClick={save} disabled={saving || letterheadBusy}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t('common.save')}</button>
        </div>
      </section>

      {/* Reusable signatures — upload once and insert any number in templates. */}
      <section className="card p-6">
        <h2 className="font-bold text-brand-900 flex items-center gap-2"><PenLine size={18} className="text-gold-500" /> {t('settings.signatures')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('settings.signatureHint')}</p>
        <div className="mt-4 flex flex-wrap gap-3 items-end">
          <div className="min-w-[180px] flex-1 max-w-sm">
            <label className="label" htmlFor="signature-name">{t('settings.signatureName')}</label>
            <input id="signature-name" className="input" value={signatureName} onChange={e => setSignatureName(e.target.value)} placeholder={t('settings.signatureNameHint')} />
          </div>
          <label className={clsx('btn-primary cursor-pointer', uploadingSignature && 'opacity-50 pointer-events-none')}>
            {uploadingSignature ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />} {t('settings.uploadSignature')}
            <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={onSignature} disabled={uploadingSignature} />
          </label>
        </div>
        {signatures.length === 0
          ? <p className="mt-4 text-sm text-slate-500">{t('settings.noSignatures')}</p>
          : <div className="mt-4 grid sm:grid-cols-2 gap-3">{signatures.map(sign => (
            <div key={sign.id} className="flex items-center gap-3 border border-slate-200 rounded-xl p-3 min-w-0">
              {safeRasterDataUri(sign.dataUri) ? <img src={safeRasterDataUri(sign.dataUri)!} alt={sign.name} className="w-28 h-16 object-contain bg-white border border-slate-100 rounded" /> : <ImageIcon size={24} className="text-slate-400" />}
              <span className="flex-1 min-w-0 text-sm font-semibold truncate" title={sign.name}>{sign.name}</span>
              <button className="btn-icon text-red-600" onClick={() => removeSignature(sign.id)} title={t('common.delete')} aria-label={`${t('common.delete')} ${sign.name}`}><Trash2 size={16} /></button>
            </div>
          ))}</div>}
      </section>

      {/* App language */}
      <section className="card p-6">
        <h2 className="font-bold text-brand-900 flex items-center gap-2"><Globe2 size={18} className="text-gold-500" /> {t('settings.appLanguage')}</h2>
        <div className="mt-3 flex gap-2">
          {([['en', 'EN · English'], ['mr', 'MR · मराठी'], ['hi', 'HI · हिन्दी']] as const).map(([lng, label]) => (
            <button key={lng} onClick={() => changeLang(lng)}
              className={clsx('rounded-xl border px-5 py-3 text-sm font-bold transition-all',
                i18n.language === lng ? 'border-brand-800 bg-brand-800 text-white shadow-md' : 'border-slate-200 text-slate-600 hover:border-brand-400')}>
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Installable PWA: button appears when the browser offers an install prompt. */}
      <section className="card p-6">
        <h2 className="font-semibold text-brand-900 flex items-center gap-2"><Smartphone size={18} className="text-brand-600" /> {t('settings.installApp')}</h2>
        <p className="mt-1.5 text-sm text-slate-600">{t('settings.installHint')}</p>
        {installAvailable && <button type="button" className="btn-primary mt-4" onClick={() => promptInstall().catch(e => toast('error', String(e)))}><Download size={16} /> {t('settings.installNow')}</button>}
        <p className="mt-2 text-xs text-slate-500">{t('settings.installIOS')}</p>
      </section>

      {/* Portable, local-first full workspace backup and restore. */}
      <section className="card p-5 sm:p-6 border-brand-200">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-brand-50 p-2.5 text-brand-700"><DatabaseBackup size={21} /></div>
          <div><h2 className="font-bold text-brand-900">{t('backup.title')}</h2><p className="text-xs text-slate-500">{t('backup.subtitle')}</p></div></div>
        <p className="mt-4 text-sm text-slate-600">{t('backup.detail')}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">{t('backup.exportTitle')}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{t('backup.exportHint')}</p>
            <button type="button" className="btn-primary mt-4 w-full justify-center" disabled={backupBusy} onClick={createBackup}><Download size={16} /> {t('backup.export')}</button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">{t('backup.restoreTitle')}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{t('backup.restoreHint')}</p>
            <label className="btn-raised mt-4 w-full justify-center cursor-pointer"><UploadCloud size={16} /> {t('backup.chooseFile')}
              <input type="file" accept=".json,application/json" className="sr-only" onChange={pickBackup} disabled={backupBusy} aria-label={t('backup.chooseFile')} />
            </label>
          </div>
        </div>
        {backupBusy && <p role="status" className="mt-3 text-sm text-brand-700 flex gap-2 items-center"><Loader2 size={16} className="animate-spin" />{t('backup.working')}</p>}
        {restoreFile && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
          <div className="flex gap-2 text-amber-900"><FileCheck2 size={18} className="shrink-0" /><div><p className="text-sm font-semibold">{t('backup.validated')}</p>
            <p className="text-xs">{new Date(restoreFile.exportedAt).toLocaleString()} · {t('backup.summary', { templates: restoreFile.data.templates.length, batches: restoreFile.data.batches.length, records: restoreFile.data.records.length, pdfs: restoreFile.data.generated_pdfs.length })}</p></div></div>
          <fieldset className="space-y-2"><legend className="label">{t('backup.mode')}</legend>
            {(['replace', 'merge'] as const).map(mode => <label key={mode} className="flex gap-2 rounded-lg bg-white border border-amber-200 p-3 cursor-pointer text-sm">
              <input type="radio" name="restore-mode" className="accent-brand-700 mt-1" checked={restoreMode === mode} onChange={() => { setRestoreMode(mode); setRestoreConfirmed(false) }} />
              <span><strong className="block text-slate-900">{t(`backup.${mode}`)}</strong><span className="text-xs text-slate-600">{t(`backup.${mode}Hint`)}</span></span>
            </label>)}</fieldset>
          <label className="flex gap-2 items-start text-xs text-amber-950"><input type="checkbox" className="mt-0.5 accent-brand-700" checked={restoreConfirmed} onChange={e => setRestoreConfirmed(e.target.checked)} />{t('backup.acknowledge')}</label>
          <button type="button" className={restoreMode === 'replace' ? 'btn-danger w-full justify-center' : 'btn-primary w-full justify-center'} disabled={!restoreConfirmed || backupBusy} onClick={applyRestore}>{t('backup.restoreAction')}</button>
        </div>}
      </section>

      {/* Storage note + danger zone */}
      <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-[12.5px] text-sky-900">
        <Info size={16} className="mt-0.5 shrink-0" />
        <span>{t('settings.storage')}</span>
      </div>

      <section className="rounded-xl border-2 border-red-200 bg-red-50/60 p-5">
        <h2 className="font-bold text-red-800 flex items-center gap-2"><ShieldAlert size={18} /> {t('settings.resetDb')}</h2>
        <p className="mt-1.5 text-sm text-red-800/80">{t('settings.wipeAll')}</p>
        <button className="btn-danger mt-3 text-xs" onClick={wipe}><Trash2 size={14} /> {t('settings.wipeAll')}</button>
      </section>
    </div>
  )
}
