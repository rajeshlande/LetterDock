import { isIP } from 'node:net'
import { defineConfig, type Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'node:path'

const base = process.env.VITE_BASE_PATH || '/'
const extraAllowedHosts = (process.env.ADDITIONAL_ALLOWED_HOSTS ?? '')
  .split(',')
  .map(host => host.trim())
  .filter(Boolean)
// Vite's `allowedHosts: true` disables its DNS-rebinding host check. Keep the
// local default and allow only Arena's preview domain plus explicit additions.
const allowedHosts = [...new Set(['.e2b.app', ...extraAllowedHosts])]

function hostNameFromHeader(value: string | undefined): string | null {
  if (!value || /[\s/@?#\\]/.test(value)) return null
  try {
    const url = new URL(`http://${value}`)
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '')
    return hostname && !isIP(hostname) ? hostname : null
  } catch {
    return null
  }
}

function isTrustedHostHeader(value: string | undefined): boolean {
  const hostname = hostNameFromHeader(value)
  if (!hostname) return false
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return true
  return allowedHosts.some(entry => {
    const domain = entry.replace(/^\./, '').replace(/\.$/, '').toLowerCase()
    return hostname === domain || (entry.startsWith('.') && hostname.endsWith(`.${domain}`))
  })
}

function rejectUntrustedHost(req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) {
  if (isTrustedHostHeader(req.headers.host)) return next()
  res.statusCode = 403
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.end('Forbidden host')
}

const hostHeaderGuard: Plugin = {
  name: 'letterdock-host-header-guard',
  configureServer(server) {
    server.middlewares.use(rejectUntrustedHost)
  },
  configurePreviewServer(server) {
    server.middlewares.use(rejectUntrustedHost)
  },
}

export default defineConfig({
  plugins: [
    hostHeaderGuard,
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'LetterDock — Excel to PDF Letters',
        short_name: 'LetterDock',
        description: 'Create individual English, Marathi and Hindi PDF letters from Excel records.',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#fbfbfe',
        theme_color: '#604bff',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // PGlite WASM/data, PDF libraries and font files are large, but are
        // essential for the browser-only app to actually work offline.
        globPatterns: ['**/*.{js,css,html,wasm,data,ttf,svg,png,webmanifest,ico}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  base,
  build: { assetsInlineLimit: 700 * 1024 },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: { host: process.env.DEV_SERVER_HOST || 'localhost', port: 5173, allowedHosts, cors: false },
  preview: { host: process.env.PREVIEW_SERVER_HOST || 'localhost', port: 4173, allowedHosts, cors: false },
})
