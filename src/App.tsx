import { lazy, Suspense } from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'
import Layout from '@/components/Layout'
import Dashboard from '@/pages/Dashboard'
import Upload from '@/pages/Upload'
import Templates from '@/pages/Templates'
const TemplateEditor = lazy(() => import('@/pages/TemplateEditor'))
import Generate from '@/pages/Generate'
import History from '@/pages/History'
import Settings from '@/pages/Settings'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/templates/:id" element={<Suspense fallback={<div className="card p-6 text-center text-slate-500">Loading editor…</div>}><TemplateEditor /></Suspense>} />
          <Route path="/generate" element={<Generate />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Dashboard />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
