import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard, FileSpreadsheet, FileText, FilePlus2, History, Settings,
  Globe2, CheckCircle2, AlertCircle, Info, X, FileStack, Search, Plus, PanelLeft,
  Sun, Moon, ChevronLeft, ChevronRight,
} from 'lucide-react'
import i18n from '@/i18n'
import { useToasts } from '@/store'
import { getSettings, setSettings } from '@/db'
import clsx from './clsx'
import { detectDevicePlatform } from '@/lib/device'

const MAIN = [
  { to: '/', icon: LayoutDashboard, key: 'dashboard', end: true },
  { to: '/upload', icon: FileSpreadsheet, key: 'upload' },
] as const
const WORKSPACE = [
  { to: '/templates', icon: FileText, key: 'templates' },
  { to: '/generate', icon: FilePlus2, key: 'generate' },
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
    <div className="fixed bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-5 right-4 sm:right-5 z-50 flex flex-col gap-2 w-[min(92vw,360px)]">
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

function SidebarLink({ to, icon: Icon, label, end = false, collapsed, dark }: {
  to: string; icon: typeof FileText; label: string; end?: boolean; collapsed: boolean; dark: boolean
}) {
  return <NavLink to={to} end={end} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined} className={({ isActive }) => clsx(
    'relative flex items-center gap-3 rounded-xl min-h-[44px] px-3 py-2.5 text-[13px] font-medium transition-[color,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8a7cff]',
    collapsed && 'justify-center !px-2',
    isActive ? dark ? 'bg-white/10 text-[#d4ccff] font-semibold shadow-[inset_3px_0_0_#a99cff]' : 'bg-[#efedff] text-[#604bff] font-semibold shadow-[inset_3px_0_0_#604bff]'
      : dark ? 'text-[#e0e3ed] hover:bg-white/10 hover:text-white' : 'text-[#555a6d] hover:bg-[#f4f1ff] hover:text-[#604bff]',
  )}><Icon size={19} strokeWidth={1.9} className="shrink-0" /><span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span></NavLink>
}

export default function Layout() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const devicePlatform = detectDevicePlatform()
  const isMobilePlatform = devicePlatform !== 'desktop'
  const [search, setSearch] = useState('')
  const [sidebarReady, setSidebarReady] = useState(false)
  const [sidebarDark, setSidebarDark] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const setTheme = (dark: boolean) => { setSidebarDark(dark); setSettings({ sidebar_theme: dark ? 'dark' : 'light' }).catch(console.error) }
  const setCollapsed = (value: boolean) => { setSidebarCollapsed(value); setSettings({ sidebar_collapsed: value ? 'true' : 'false' }).catch(console.error) }
  const current = ALL_NAV.find(item => item.to === location.pathname) ??
    (location.pathname.startsWith('/templates') ? WORKSPACE[0] : MAIN[0])

  useEffect(() => {
    getSettings().then(s => {
      setSidebarDark(s.sidebar_theme === 'dark')
      setSidebarCollapsed(s.sidebar_collapsed === 'true')
      const lng = s.ui_language
      if (lng && lng !== i18n.language && ['en', 'mr', 'hi'].includes(lng)) {
        i18n.changeLanguage(lng)
        document.documentElement.lang = lng
      }
    }).catch(() => {}).finally(() => setSidebarReady(true))
  }, [])

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault()
    navigate(`/history?q=${encodeURIComponent(search.trim())}`)
  }

  return (
    <div data-device={devicePlatform} data-mobile-platform={isMobilePlatform} className="min-h-screen min-h-[100svh] bg-[#dfe4ff] p-0">
      <div data-testid="app-shell" className="w-full min-h-screen min-h-[100svh] overflow-hidden bg-[#fbfbfe] lg:flex">
        {/* Desktop only: reference-inspired expanded/compact light or charcoal menu.
            Mobile keeps its existing thumb-reachable bottom navigation. */}
        <aside data-testid="desktop-sidebar" data-theme={sidebarDark ? 'dark' : 'light'} data-collapsed={sidebarCollapsed} data-ready={sidebarReady}
          className={clsx('hidden lg:flex shrink-0 flex-col border-r transition-[width,background-color,border-color] duration-200', sidebarCollapsed ? 'w-[78px]' : 'w-[252px]', isMobilePlatform && '!hidden', sidebarDark ? 'bg-[#353944] border-[#4b505c] text-white' : 'bg-white border-[#ececf4] text-[#24293a]')}>
          <div className={clsx('flex items-center gap-2.5 py-5', sidebarCollapsed ? 'justify-center px-2' : 'px-5')}>
            <Link to="/" title={sidebarCollapsed ? 'LetterDock' : undefined} aria-label="LetterDock" className="flex min-w-0 items-center gap-2.5 focus-visible:ring-2 focus-visible:ring-[#6eaaff]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#604bff] text-white shadow-[0_5px_13px_rgba(96,75,255,.28)]"><FileStack size={20} strokeWidth={2.2} /></span>
              {!sidebarCollapsed && <span className={clsx('font-sans text-[19px] font-semibold tracking-[-.04em] whitespace-nowrap', sidebarDark ? 'text-white' : 'text-[#1f2030]')}>LetterDock</span>}
            </Link>
          </div>
          <div className={clsx('mx-3 mb-4 flex items-center rounded-xl border px-3 py-2.5 text-[11px] font-semibold', sidebarCollapsed && 'justify-center !px-1', sidebarDark ? 'bg-white/10 border-white/10 text-[#e5e8f2]' : 'bg-[#f7f9ff] border-[#e9edf6] text-[#4c5061]')}>
            <span title={t('shell.localWorkspace')} className="flex items-center gap-2 min-w-0"><span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" /> {!sidebarCollapsed && <span className="truncate">{t('shell.localWorkspace')}</span>}</span>
          </div>
          <nav className={clsx('flex-1 overflow-y-auto px-3 pb-5', sidebarCollapsed && '!px-2')} aria-label={t('shell.navigation')}>
            {!sidebarCollapsed && <div className={clsx('px-3 pb-2 text-[10px] font-bold uppercase tracking-[.13em]', sidebarDark ? 'text-[#c4c8d3]' : 'text-[#8a8da0]')}>{t('shell.main')}</div>}
            <div className="space-y-1">{MAIN.map(item => <SidebarLink key={item.key} to={item.to} icon={item.icon} label={t(`nav.${item.key}`)} end={'end' in item} dark={sidebarDark} collapsed={sidebarCollapsed} />)}</div>
            <div className={clsx('pt-6', !sidebarCollapsed && 'px-3 pb-2 text-[10px] font-bold uppercase tracking-[.13em]', sidebarDark ? 'text-[#c4c8d3]' : 'text-[#8a8da0]')}>{!sidebarCollapsed && t('shell.workspace')}</div>
            <div className="space-y-1">{WORKSPACE.map(item => <SidebarLink key={item.key} to={item.to} icon={item.icon} label={t(`nav.${item.key}`)} dark={sidebarDark} collapsed={sidebarCollapsed} />)}</div>
          </nav>
          <div className={clsx('mx-3 border-t pt-3 pb-3', sidebarDark ? 'border-white/15' : 'border-[#ececf4]')}>
            <SidebarLink to="/settings" icon={Settings} label={t('nav.settings')} dark={sidebarDark} collapsed={sidebarCollapsed} />
            {!sidebarCollapsed && <div role="group" aria-label={t('shell.sidebarTheme')} className={clsx('mt-3 grid grid-cols-2 gap-1 rounded-xl p-1', sidebarDark ? 'bg-[#272c35]' : 'bg-[#eef2fa]')}>
              <button type="button" aria-pressed={!sidebarDark} disabled={!sidebarReady} onClick={() => setTheme(false)} className={clsx('flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#6eaaff]', !sidebarDark ? 'bg-white text-[#604bff] shadow-sm' : 'text-slate-300 hover:text-white')}><Sun size={15} />{t('shell.light')}</button>
              <button type="button" aria-pressed={sidebarDark} disabled={!sidebarReady} onClick={() => setTheme(true)} className={clsx('flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#6eaaff]', sidebarDark ? 'bg-[#5a6272] text-white shadow-sm' : 'text-slate-500 hover:text-slate-900')}><Moon size={15} />{t('shell.dark')}</button>
            </div>}
            <button type="button" onClick={() => setCollapsed(!sidebarCollapsed)} disabled={!sidebarReady} title={t(sidebarCollapsed ? 'shell.expandMenu' : 'shell.collapseMenu')} aria-label={t(sidebarCollapsed ? 'shell.expandMenu' : 'shell.collapseMenu')}
              className={clsx('mt-3 flex w-full items-center rounded-lg min-h-[40px] text-xs font-semibold focus-visible:ring-2 focus-visible:ring-[#6eaaff] transition-colors', sidebarCollapsed ? 'justify-center' : 'justify-between px-3', sidebarDark ? 'text-[#d6dbe5] hover:bg-white/10' : 'text-slate-500 hover:bg-[#f2f6ff]')}>
              {!sidebarCollapsed && <span className="flex items-center gap-2"><PanelLeft size={16} />{t('shell.collapseMenu')}</span>}
              {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 flex flex-col">
          {/* Header follows the reference: quiet context on the left, useful search/actions on the right. */}
          <header className="flex flex-wrap items-center gap-3 border-b border-[#f0f0f6] bg-white px-4 sm:px-7 py-3.5 min-h-[76px]">
            <Link to="/" className={clsx('lg:hidden inline-flex items-center gap-2 font-semibold tracking-tight text-[#25253b]', isMobilePlatform && 'lg:!inline-flex')}><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><FileStack size={18} /></span>LetterDock</Link>
            <div className={clsx('hidden lg:block min-w-0 mr-auto', isMobilePlatform && 'lg:!hidden')}>
              <div className="text-[11px] font-medium text-slate-600">{t('shell.workspace')}</div>
              <div className="text-[14px] font-semibold text-[#333447]">{t(`nav.${current.key}`)}</div>
            </div>
            <form onSubmit={onSearch} role="search" className={clsx('order-3 lg:order-none w-full sm:w-auto sm:flex-1 lg:flex-none lg:w-[260px] xl:w-[300px] relative lg:ml-auto', isMobilePlatform && 'lg:!order-3 lg:!w-full lg:!flex-1')}>
              <label htmlFor="workspace-search" className="sr-only">{t('shell.search')}</label>
              <input id="workspace-search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('shell.search')}
                className="w-full rounded-full border border-[#ddd8ff] bg-white py-2.5 pl-4 pr-10 text-[12px] text-slate-700 outline-none placeholder:text-slate-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
              <button type="submit" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-full text-slate-600 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500" aria-label={t('shell.search')}><Search size={17} /></button>
            </form>
            <Link to="/upload" className="hidden sm:inline-flex btn-primary !rounded-full !px-3 sm:!px-4 !py-2.5 text-xs whitespace-nowrap"><Plus size={15} /> <span className="hidden sm:inline">{t('shell.newBatch')}</span><span className="sm:hidden">{t('nav.upload')}</span></Link>
            <LanguageSwitcher compact />
          </header>

          {/* Thumb-reachable destinations on phones. */}
          <nav className={clsx('lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-stretch justify-around border-t border-[#e8e8f2] bg-white/95 backdrop-blur-xl px-1 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_rgba(40,36,100,.08)]', isMobilePlatform && '!flex')} aria-label={t('shell.navigation')}>
            {ALL_NAV.map(item => <NavLink key={item.key} to={item.to} end={'end' in item} className={({ isActive }) => clsx('min-w-0 flex-1 flex flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[10px] leading-tight font-medium focus-visible:ring-2 focus-visible:ring-brand-400', isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-500')}>
              <item.icon size={20} strokeWidth={1.8} /><span className="max-w-full truncate">{item.key === 'upload' ? t('shell.mobileUpload') : t(`nav.${item.key}`)}</span>
            </NavLink>)}
          </nav>

          <main className={clsx('flex-1 min-w-0 px-4 sm:px-7 xl:px-8 pt-6', isMobilePlatform ? 'pb-28 sm:pt-8 sm:pb-28 lg:pb-28' : 'pb-28 sm:pt-8 sm:pb-28 lg:pb-8')}>
            <Outlet />
          </main>
        </div>
      </div>
      <Toasts />
      <div id="print-area" className="hidden" />
    </div>
  )
}
