import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  FileSpreadsheet, FileText, CheckCircle2, Hourglass, ArrowRight, Sparkles,
  LayoutTemplate, Wand2, FileUp, MousePointerClick,
} from 'lucide-react'
import { stats, listBatches, listHistory } from '@/db'
import type { BatchWithStats, HistoryItem } from '@/types'
import { formatWhen } from '@/lib/format'
import i18n from '@/i18n'

export default function Dashboard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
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
    { label: t('dashboard.templates'), value: s.templates, icon: LayoutTemplate, tint: 'bg-violet-100 text-violet-700' },
    { label: t('dashboard.batches'), value: s.batches, icon: FileSpreadsheet, tint: 'bg-sky-100 text-sky-700' },
    { label: t('dashboard.generated'), value: s.generated, icon: CheckCircle2, tint: 'bg-emerald-100 text-emerald-700' },
    { label: t('dashboard.pending'), value: s.pending, icon: Hourglass, tint: 'bg-amber-100 text-amber-700' },
  ]

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-950 via-brand-800 to-brand-700 text-white p-6 sm:p-8 shadow-card">
        <svg className="pointer-events-none absolute -right-10 -top-12 h-64 w-64 opacity-15" viewBox="0 0 200 200" fill="none">
          <rect x="30" y="10" width="140" height="180" rx="8" stroke="#d4a437" strokeWidth="6" />
          <line x1="55" y1="60" x2="145" y2="60" stroke="#d4a437" strokeWidth="5" />
          <line x1="55" y1="90" x2="145" y2="90" stroke="#ffffff" strokeWidth="4" />
          <line x1="55" y1="115" x2="145" y2="115" stroke="#ffffff" strokeWidth="4" />
          <line x1="55" y1="140" x2="110" y2="140" stroke="#ffffff" strokeWidth="4" />
        </svg>
        <div className="relative">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-400">{t('app.tagline')}</div>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold">{t('dashboard.title')}</h1>
          <p className="mt-2 max-w-xl text-sm sm:text-[15px] text-brand-100">{t('dashboard.subtitle')}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button onClick={() => navigate('/upload')} className="btn-gold"><FileUp size={16} /> {t('dashboard.ctaUpload')}</button>
            <button onClick={() => navigate('/generate')} className="btn bg-white/10 text-white border border-white/25 hover:bg-white/20"><Sparkles size={16} /> {t('nav.generate')}</button>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map(({ label, value, icon: Icon, tint }) => (
          <div key={label} className="card p-4 sm:p-5">
            <div className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${tint}`}><Icon size={18} /></div>
            <div className="stat-num mt-3">{statsLoading ? "—" : value}</div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Quick start */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center gap-2 text-brand-900 font-bold"><Wand2 size={17} className="text-gold-500" /> {t('dashboard.quickStart')}</div>
          <ol className="mt-4 space-y-4">
            {[
              { n: 1, text: t('dashboard.step1'), icon: FileSpreadsheet, to: '/upload' },
              { n: 2, text: t('dashboard.step2'), icon: FileText, to: '/templates' },
              { n: 3, text: t('dashboard.step3'), icon: MousePointerClick, to: '/generate' },
            ].map(({ n, text, icon: Icon, to }) => (
              <li key={n}>
                <Link to={to} className="flex items-center gap-3 group">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-800 text-white text-sm font-bold group-hover:bg-gold-500 group-hover:text-brand-950 transition-colors">{n}</span>
                  <Icon size={17} className="text-slate-400 shrink-0" />
                  <span className="text-sm text-slate-700 group-hover:text-brand-900 font-medium">{text}</span>
                  <ArrowRight size={14} className="ml-auto text-slate-300 group-hover:text-brand-700 transition-all group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ol>
        </div>

        {/* Recent batches */}
        <div className="card p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-brand-900">{t('dashboard.recentBatches')}</div>
            <Link to="/upload" className="text-xs font-semibold text-brand-700 hover:text-brand-900 inline-flex items-center gap-1">{t('dashboard.ctaUpload')} <ArrowRight size={12} /></Link>
          </div>
          {batches.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 bg-slate-50 rounded-lg p-4 border border-dashed border-slate-200">{t('dashboard.emptyBatches')}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {batches.map(b => (
                <li key={b.id}>
                  <Link to="/generate" className="flex items-center gap-3 py-2.5 hover:bg-slate-50 rounded-lg px-2 -mx-2">
                    <FileSpreadsheet size={17} className="text-emerald-600 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-800 truncate">{b.filename}</span>
                      <span className="block text-[11px] text-slate-500">{formatWhen(b.uploadedAt, i18n.language)}</span>
                    </span>
                    <span className="ml-auto text-[11px] font-semibold text-slate-600 whitespace-nowrap">{b.generatedCount}/{b.rowCount} · {t('common.status.generated')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="font-bold text-brand-900 text-sm">{t('dashboard.recentGenerated')}</div>
            {recent.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">{t('dashboard.emptyGenerated')}</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {recent.map(r => (
                  <li key={r.id} className="flex items-center gap-2 py-2 text-sm">
                    <FileText size={15} className="text-brand-700 shrink-0" />
                    <span className="truncate text-slate-700">{r.filename ?? r.data['Name'] ?? `Row ${r.rowNumber}`}</span>
                    <span className="ml-auto text-[11px] text-slate-400 whitespace-nowrap">{formatWhen(r.generatedAt, i18n.language)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
