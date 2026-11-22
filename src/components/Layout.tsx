import { useEffect } from 'react'
import { NavLink, Outlet, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard, FileSpreadsheet, FileText, Sparkles, History, Settings,
  Globe, CheckCircle2, AlertCircle, Info, X, FileStack,
} from 'lucide-react'
import i18n from '@/i18n'
import { useToasts } from '@/store'
import { getSettings, setSettings } from '@/db'
import clsx from './clsx'

const NAV = [
  { to: '/', icon: LayoutDashboard, key: 'dashboard', end: true },
  { to: '/upload', icon: FileSpreadsheet, key: 'upload' },
  { to: '/templates', icon: FileText, key: 'templates' },
  { to: '/generate', icon: Sparkles, key: 'generate' },
  { to: '/history', icon: History, key: 'history' },
  { to: '/settings', icon: Settings, key: 'settings' },
] as const

function LanguageSwitcher() {
  const handle = (lng: string) => {
    i18n.changeLanguage(lng)
    document.documentElement.lang = lng
    setSettings({ ui_language: lng }).catch(() => {})
  }
  return (
    <label className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 transition-colors pl-2.5 pr-2 py-1.5 cursor-pointer">
      <Globe size={15} className="text-gold-400 shrink-0" />
      <select
        aria-label="App language"
        value={i18n.language}
        onChange={e => handle(e.target.value)}
        className="bg-transparent text-[13px] font-semibold text-white border-none focus:ring-0 cursor-pointer [&>option]:text-slate-800"
      >
        <option value="en">EN · English</option>
        <option value="mr">MR · मराठी</option>
        <option value="hi">HI · हिन्दी</option>
      </select>
    </label>
  )
}

function Toasts() {
  const { toasts, dismiss } = useToasts()
  const icons = { success: CheckCircle2, error: AlertCircle, info: Info }
  const colors = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    error: 'border-red-200 bg-red-50 text-red-800',
    info: 'border-sky-200 bg-sky-50 text-sky-800',
  }
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 w-[min(92vw,360px)]">
      {toasts.map(t => {
        const Icon = icons[t.kind]
        return (
          <div key={t.id} className={clsx('flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg text-sm font-medium', colors[t.kind])}>
            <Icon size={18} className="mt-0.5 shrink-0" />
            <span className="flex-1">{t.text}</span>
            <button onClick={() => dismiss(t.id)} aria-label="dismiss"><X size={16} /></button>
          </div>
        )
      })}
    </div>
  )
}

export default function Layout() {
  const { t } = useTranslation()
  useEffect(() => {
    getSettings().then(s => {
      const lng = s.ui_language
      if (lng && lng !== i18n.language && ['en', 'mr', 'hi'].includes(lng)) {
        i18n.changeLanguage(lng)
        document.documentElement.lang = lng
      }
    }).catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Sidebar (desktop) */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-[264px] flex-col bg-gradient-to-b from-brand-950 via-[#1d3454] to-brand-900 text-white">
        <Link to="/" className="flex items-center gap-3 px-5 pt-6 pb-5 border-b border-white/10">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500/90 shadow-inner">
            <FileStack size={22} strokeWidth={2.2} className="text-brand-950" />
          </div>
          <div className="leading-tight">
            <div className="font-serif text-[19px] font-bold tracking-wide">Lettera Bulk</div>
            <div className="text-[10.5px] uppercase tracking-[0.14em] text-gold-400 font-semibold">Excel → PDF Letters</div>
          </div>
        </Link>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV.map(({ to, icon: Icon, key, ...rest }) => (
            <NavLink
              key={key} to={to} end={'end' in rest ? rest.end : false}
              className={({ isActive }) => clsx(
                'flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[13.5px] font-semibold transition-all',
                isActive ? 'bg-gold-500 text-brand-950 shadow-md translate-x-0.5' : 'text-slate-200 hover:bg-white/10 hover:text-white',
              )}
            >
              <Icon size={18} strokeWidth={2} />
              <span>{t(`nav.${key}`)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="px-5 pb-5 pt-3 border-t border-white/10 space-y-3">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">{t('settings.appLanguage')}</div>
          <LanguageSwitcher />
          <div className="text-[10px] text-slate-500 font-mono">PGlite · IndexedDB · offline-first</div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-40 bg-brand-950 text-white shadow-md">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2 font-serif font-bold">
            <FileStack size={20} className="text-gold-400" /> Lettera Bulk
          </Link>
          <LanguageSwitcher />
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2 scrollbar-none">
          {NAV.map(({ to, icon: Icon, key, ...rest }) => (
            <NavLink
              key={key} to={to} end={'end' in rest ? rest.end : false}
              className={({ isActive }) => clsx(
                'flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-semibold',
                isActive ? 'bg-gold-500 text-brand-950' : 'text-slate-200 bg-white/5',
              )}
            >
              <Icon size={14} /> {t(`nav.${key}`)}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="lg:pl-[264px]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
          <Outlet />
        </div>
      </main>

      <Toasts />
      <div id="print-area" className="hidden" />
    </div>
  )
}
