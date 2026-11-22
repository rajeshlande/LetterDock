import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard, FileSpreadsheet, FileText, Sparkles, History, Settings,
  Globe2, CheckCircle2, AlertCircle, Info, X, FileStack, Search, Plus, PanelLeft,
} from 'lucide-react'
import i18n from '@/i18n'
import { useToasts } from '@/store'
import { getSettings, setSettings } from '@/db'
import clsx from './clsx'

const MAIN = [
  { to: '/', icon: LayoutDashboard, key: 'dashboard', end: true },
  { to: '/upload', icon: FileSpreadsheet, key: 'upload' },
] as const
const WORKSPACE = [
  { to: '/templates', icon: FileText, key: 'templates' },
  { to: '/generate', icon: Sparkles, key: 'generate' },
  { to: '/history', icon: History, key: 'history' },
] as const
const ALL_NAV = [...MAIN, ...WORKSPACE, { to: '/settings', icon: Settings, key: 'settings' }] as const

function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const handle = (lng: string) => {
    i18n.changeLanguage(lng)
    document.documentElement.lang = lng
    setSettings({ ui_language: lng }).catch(() => {})
  }
  return (
    <label className={clsx('inline-flex items-center gap-2 rounded-xl border border-[#e8e8f0] bg-white px-2.5 py-2 text-slate-700', compact && 'shrink-0')}>
      <Globe2 size={15} className="text-brand-600 shrink-0" />
      <select aria-label={t('settings.appLanguage')} value={i18n.language} onChange={e => handle(e.target.value)}
        className="max-w-[130px] bg-transparent text-xs font-semibold border-none outline-none cursor-pointer">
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
    info: 'border-brand-200 bg-brand-50 text-brand-900',
  }
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 w-[min(92vw,360px)]">
      {toasts.map(item => {
        const Icon = icons[item.kind]
        return <div key={item.id} className={clsx('flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg text-sm font-medium', colors[item.kind])}>
          <Icon size={18} className="mt-0.5 shrink-0" /><span className="flex-1">{item.text}</span>
          <button onClick={() => dismiss(item.id)} aria-label="dismiss" className="rounded focus-visible:ring-2 focus-visible:ring-brand-500"><X size={16} /></button>
        </div>
      })}
    </div>
  )
}

function SidebarLink({ to, icon: Icon, label, end = false }: { to: string; icon: typeof FileText; label: string; end?: boolean }) {
  return <NavLink to={to} end={end} className={({ isActive }) => clsx(
    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-400',
    isActive ? 'bg-[#efedff] text-brand-700 font-semibold' : 'text-[#4b5060] hover:bg-[#f6f6fb] hover:text-[#29243e]',
  )}><Icon size={17} strokeWidth={1.85} className="shrink-0" /><span>{label}</span></NavLink>
}

export default function Layout() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const current = ALL_NAV.find(item => item.to === location.pathname) ??
    (location.pathname.startsWith('/templates') ? WORKSPACE[0] : MAIN[0])

  useEffect(() => {
    getSettings().then(s => {
      const lng = s.ui_language
      if (lng && lng !== i18n.language && ['en', 'mr', 'hi'].includes(lng)) {
        i18n.changeLanguage(lng)
        document.documentElement.lang = lng
      }
    }).catch(() => {})
  }, [])

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault()
    navigate(`/history?q=${encodeURIComponent(search.trim())}`)
  }

  return (
    <div className="min-h-screen bg-[#dfe4ff] p-0 md:p-5 xl:p-8">
      <div className="mx-auto max-w-[1536px] min-h-screen md:min-h-[calc(100vh-40px)] xl:min-h-[calc(100vh-64px)] overflow-hidden bg-[#fbfbfe] md:rounded-[26px] border border-white/80 shadow-[0_22px_68px_rgba(54,48,145,.13)] lg:flex">
        {/* Reference-inspired light sidebar */}
        <aside className="hidden lg:flex w-[220px] xl:w-[236px] shrink-0 flex-col bg-white border-r border-[#ececf4]">
          <Link to="/" className="flex items-center gap-2.5 px-5 py-6 focus-visible:ring-2 focus-visible:ring-brand-500">
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-brand-600 text-white shadow-[0_5px_13px_rgba(96,75,255,.22)]"><FileStack size={20} strokeWidth={2.2} /></span>
            <span className="font-sans text-[20px] font-semibold tracking-[-.04em] text-[#1f2030]">Lettera <span className="text-brand-600">Bulk</span></span>
          </Link>
          <div className="mx-3 mb-5 flex items-center justify-between rounded-xl border border-[#e9e9f0] bg-[#fafaff] px-3 py-2.5 text-[12px] font-semibold text-[#4c5061]">
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" /> {t('shell.localWorkspace')}</span><PanelLeft size={14} className="text-slate-400" />
          </div>
          <nav className="flex-1 overflow-y-auto px-3 pb-5" aria-label={t('shell.navigation')}>
            <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[.13em] text-[#a1a4b1]">{t('shell.main')}</div>
            <div className="space-y-1">{MAIN.map(item => <SidebarLink key={item.key} to={item.to} icon={item.icon} label={t(`nav.${item.key}`)} end={'end' in item} />)}</div>
            <div className="px-3 pb-2 pt-7 text-[10px] font-semibold uppercase tracking-[.13em] text-[#a1a4b1]">{t('shell.workspace')}</div>
            <div className="space-y-1">{WORKSPACE.map(item => <SidebarLink key={item.key} to={item.to} icon={item.icon} label={t(`nav.${item.key}`)} />)}</div>
          </nav>
          <div className="mx-4 border-t border-[#ececf4] pt-3 pb-4">
            <SidebarLink to="/settings" icon={Settings} label={t('nav.settings')} />
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#f5f4ff] px-2.5 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">LB</span>
              <span className="min-w-0"><span className="block text-[12px] font-semibold text-[#333447]">Lettera Bulk</span><span className="block text-[10px] text-slate-500">PGlite · {t('shell.onThisDevice')}</span></span>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1 flex flex-col">
          {/* Header follows the reference: quiet context on the left, useful search/actions on the right. */}
          <header className="flex flex-wrap items-center gap-3 border-b border-[#f0f0f6] bg-white px-4 sm:px-7 py-3.5 min-h-[76px]">
            <Link to="/" className="lg:hidden inline-flex items-center gap-2 font-semibold tracking-tight text-[#25253b]"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><FileStack size={18} /></span>Lettera Bulk</Link>
            <div className="hidden lg:block min-w-0 mr-auto">
              <div className="text-[11px] font-medium text-slate-400">{t('shell.workspace')}</div>
              <div className="text-[14px] font-semibold text-[#333447]">{t(`nav.${current.key}`)}</div>
            </div>
            <form onSubmit={onSearch} role="search" className="order-3 lg:order-none w-full sm:w-auto sm:flex-1 lg:flex-none lg:w-[260px] xl:w-[300px] relative lg:ml-auto">
              <label htmlFor="workspace-search" className="sr-only">{t('shell.search')}</label>
              <input id="workspace-search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('shell.search')}
                className="w-full rounded-full border border-[#ddd8ff] bg-white py-2.5 pl-4 pr-10 text-[12px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
              <button type="submit" className="absolute inset-y-0 right-3 flex items-center text-slate-600 hover:text-brand-600" aria-label={t('shell.search')}><Search size={17} /></button>
            </form>
            <Link to="/upload" className="hidden sm:inline-flex btn-primary !rounded-full !px-3 sm:!px-4 !py-2.5 text-xs whitespace-nowrap"><Plus size={15} /> <span className="hidden sm:inline">{t('shell.newBatch')}</span><span className="sm:hidden">{t('nav.upload')}</span></Link>
            <LanguageSwitcher compact />
          </header>

          {/* Thumb-reachable destinations on phones. */}
          <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-stretch justify-around border-t border-[#e8e8f2] bg-white/95 backdrop-blur-xl px-1 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(40,36,100,.08)]" aria-label={t('shell.navigation')}>
            {ALL_NAV.map(item => <NavLink key={item.key} to={item.to} end={'end' in item} className={({ isActive }) => clsx('min-w-0 flex-1 flex flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[10px] leading-tight font-medium focus-visible:ring-2 focus-visible:ring-brand-400', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-500')}>
              <item.icon size={20} strokeWidth={1.8} /><span className="max-w-full truncate">{item.key === 'upload' ? t('shell.mobileUpload') : t(`nav.${item.key}`)}</span>
            </NavLink>)}
          </nav>

          <main className="flex-1 min-w-0 px-4 sm:px-7 xl:px-8 pt-6 pb-28 sm:pt-8 sm:pb-28 lg:pb-8">
            <Outlet />
          </main>
        </div>
      </div>
      <Toasts />
      <div id="print-area" className="hidden" />
    </div>
  )
}
