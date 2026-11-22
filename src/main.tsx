import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import './lib/install'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { initDb } from './db'

initDb().catch(err => console.error('PGlite init failed:', err))

// The service worker precaches the app shell, PGlite runtime, fonts and PDF code.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
