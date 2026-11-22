import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  FileSpreadsheet, FileText, CheckCircle2, Hourglass, ArrowRight, FilePlus2,
  LayoutTemplate, Wand2, FileUp, MousePointerClick, Plus,
} from 'lucide-react'
import { stats, listBatches, listHistory } from '@/db'
import type { BatchWithStats, HistoryItem } from '@/types'
import { formatWhen } from '@/lib/format'
import i18n from '@/i18n'

export default function Dashboard() {
  const { t } = useTranslation()
  const [s, setS] = useState({ templates: 0, batches: 0, generated: 0, pending: 0 })
  const [statsLoading, setStatsLoading] = useState(true)
  const [batches, setBatches] = useState<BatchWithStats[]>([])
  const [recent, setRecent] = useState<HistoryItem[]>([])

  useEffect(() => {
    stats().then(setS).catch(console.error).finally(() => setStatsLoading(false))
    listBatches().then(b => setBatches(b.slice(0, 5))).catch(console.error)
    listHistory().then(h => setRecent(h.filter(i => i.status === 'generated').slice(0, 5))).catch(console.error)
  }, [])

  const cards = [
    { label: t('dashboard.templates'), value: s.templates, icon: LayoutTemplate, tint: 'bg-[#f0edff] text-[#6a55e9]', to: '/templates', detail: t('dashboard.openTemplates') },
    { label: t('dashboard.batches'), value: s.batches, icon: FileSpreadsheet, tint: 'bg-[#eef7ff] text-[#4a93d8]', to: '/upload', detail: t('dashboard.openBatches') },
    { label: t('dashboard.generated'), value: s.generated, icon: CheckCircle2, tint: 'bg-[#e9fbf1] text-[#21b96b]', to: '/history', detail: t('dashboard.openHistory') },
    { label: t('dashboard.pending'), value: s.pending, icon: Hourglass, tint: 'bg-[#fff5e9] text-[#eea638]', to: '/generate', detail: t('dashboard.openGenerate') },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[28px] sm:text-[30px] font-semibold tracking-[-.045em] text-[#202135]">{t('dashboard.title')}</h1>
            <span className="rounded-md bg-[#efedff] px-2 py-1 text-[11px] font-semibold text-brand-700">{t('shell.localWorkspace')}</span>
          </div>
          <p className="mt-0.5 text-[13px] text-[#526071]">{t('dashboard.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/generate" className="btn-ghost !rounded-full text-[12px]"><FilePlus2 size={15} /> {t('nav.generate')}</Link>
          <Link to="/upload" className="btn-primary !rounded-full text-[12px]"><Plus size={15} /> {t('dashboard.ctaUpload')}</Link>
        </div>
      </div>

      {/* Compact metric row: labels on top, values below, quiet icon at right. */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        {cards.map(({ label, value, icon: Icon, tint, to, detail }) => (
          <Link to={to} key={label} className="card group block p-4 sm:p-5 transition-[border-color,box-shadow] hover:border-[#cbd8ea] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-brand-500">
            <div className="text-[12px] font-medium text-[#5c6071]">{label}</div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="stat-num">{statsLoading ? '—' : value.toLocaleString(i18n.language === 'en' ? 'en-IN' : `${i18n.language}-IN`)}</div>
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tint}`}><Icon size={17} strokeWidth={1.8} /></div>
            </div>
            <div className="mt-3 flex items-center gap-1 text-[11px] text-[#526071] group-hover:text-brand-600 transition-colors">{detail} <ArrowRight size={12} /></div>
          </Link>
        ))}
      </div>

      <div className="grid xl:grid-cols-5 gap-5">
        <section className="card p-5 sm:p-6 xl:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div><h2 className="text-[17px] font-semibold text-[#292a3d]">{t('dashboard.quickStart')}</h2><p className="mt-1 text-[12px] text-slate-600">{t('dashboard.quickStartHint')}</p></div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Wand2 size={18} /></span>
          </div>
          <ol className="mt-5 divide-y divide-[#f0f1f6]">
            {[
              { n: '01', text: t('dashboard.step1'), icon: FileUp, to: '/upload' },
              { n: '02', text: t('dashboard.step2'), icon: FileText, to: '/templates' },
              { n: '03', text: t('dashboard.step3'), icon: MousePointerClick, to: '/generate' },
            ].map(({ n, text, icon: Icon, to }) => <li key={n}>
              <Link to={to} className="flex items-center gap-3 py-4 group rounded-lg focus-visible:outline-2 focus-visible:outline-brand-500">
                <span className="text-[11px] font-semibold text-brand-500">{n}</span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f5f5fb] text-[#6e7182] group-hover:bg-brand-50 group-hover:text-brand-600"><Icon size={16} /></span>
                <span className="text-[13px] font-medium text-[#484b5b] group-hover:text-brand-700">{text}</span>
                <ArrowRight size={14} className="ml-auto shrink-0 text-slate-300 group-hover:text-brand-600" />
              </Link>
            </li>)}
          </ol>
        </section>

        <section className="card overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-5 border-b border-[#f0f1f6]">
            <div><h2 className="text-[17px] font-semibold text-[#292a3d]">{t('dashboard.recentBatches')}</h2><p className="mt-1 text-[12px] text-slate-600">{t('dashboard.recentHint')}</p></div>
            <Link to="/upload" className="text-[12px] font-semibold text-brand-600 inline-flex items-center gap-1 hover:text-brand-800">{t('nav.upload')} <ArrowRight size={13} /></Link>
          </div>
          {batches.length === 0 ? (
            <div className="m-5 rounded-xl border border-dashed border-[#e3e0fa] bg-[#faf9ff] p-6 text-center">
              <FileSpreadsheet size={24} className="mx-auto text-brand-400 mb-2" />
              <p className="text-sm text-slate-500">{t('dashboard.emptyBatches')}</p>
              <Link to="/upload" className="inline-flex mt-3 text-[12px] font-semibold text-brand-600">{t('dashboard.ctaUpload')} <ArrowRight size={13} className="ml-1 mt-0.5" /></Link>
            </div>
          ) : <ul className="divide-y divide-[#f1f2f6] px-5 sm:px-6">{batches.map(b => <li key={b.id}>
            <Link to="/generate" className="flex items-center gap-3.5 py-3.5 group">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eff1ff] text-brand-600"><FileSpreadsheet size={18} /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold text-[#373849] group-hover:text-brand-700">{b.filename}</span><span className="block text-[11px] text-[#596579]">{formatWhen(b.uploadedAt, i18n.language)} · {b.rowCount} {t('common.rows')}</span></span>
              <span className="rounded-full bg-[#edfbf3] px-2.5 py-1 text-[11px] font-medium text-[#187c37]">{b.generatedCount}/{b.rowCount} ✓</span>
              <ArrowRight size={14} className="text-slate-300" />
            </Link>
          </li>)}</ul>}
          <div className="px-5 sm:px-6 py-4 border-t border-[#f0f1f6] bg-[#fdfdff]">
            <div className="text-[12px] font-semibold text-[#45485a]">{t('dashboard.recentGenerated')}</div>
            {recent.length === 0 ? <div className="mt-2 space-y-2"><p className="text-[12px] text-slate-500">{t('dashboard.emptyGenerated')}</p><Link to={batches.length ? '/generate' : '/upload'} className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700 hover:underline">{t(batches.length ? 'dashboard.openGenerate' : 'dashboard.openBatches')} <ArrowRight size={13} /></Link></div>
              : <ul className="mt-2 space-y-2">{recent.map(r => <li key={r.id} className="flex items-center gap-2 text-[12px]">
                <FileText size={14} className="text-brand-500 shrink-0" /><span className="truncate text-slate-600">{r.filename ?? r.data['Name'] ?? `Row ${r.rowNumber}`}</span><span className="ml-auto shrink-0 text-[11px] text-slate-600">{formatWhen(r.generatedAt, i18n.language)}</span>
              </li>)}</ul>}
          </div>
        </section>
      </div>
    </div>
  )
}
