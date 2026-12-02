import assert from 'node:assert/strict'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const distRoot = resolve(projectRoot, 'dist')
const port = Number(process.env.BROWSER_TEST_PORT || 4173)
const appPath = '/LetterDock/'
const origin = `http://127.0.0.1:${port}`
const testFiles = [
  'tests/backup-browser.mjs',
  'tests/combined-pdf-browser.mjs',
  'tests/docx-browser.mjs',
  'tests/controls-browser.mjs',
  'tests/device-layout-browser.mjs',
  'tests/portable-settings-browser.mjs',
  'tests/pwa-fonts-offline-browser.mjs',
  'tests/responsive-browser.mjs',
  'tests/security-browser.mjs',
  'tests/spreadsheet-size-browser.mjs',
  'tests/spreadsheet-archive-browser.mjs',
  'tests/spreadsheet-resource-browser.mjs',
  'tests/tiptap-template-browser.mjs',
  'tests/uploaded-data-browser.mjs',
  'tests/whatsapp-browser.mjs',
]
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.data': 'application/octet-stream',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
}

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url || '/', origin).pathname)
    if (pathname === '/LetterDock') {
      response.writeHead(302, { location: appPath })
      response.end()
      return
    }
    if (!pathname.startsWith(appPath)) {
      response.writeHead(404)
      response.end('Not found')
      return
    }
    const relativePath = pathname.slice(appPath.length)
    let filePath = resolve(distRoot, relativePath || 'index.html')
    assert.ok(filePath === distRoot || filePath.startsWith(`${distRoot}${sep}`), 'request path must stay inside dist')
    let info = await stat(filePath).catch(() => null)
    if (info?.isDirectory()) {
      filePath = resolve(filePath, 'index.html')
      info = await stat(filePath).catch(() => null)
    }
    if (!info?.isFile()) {
      response.writeHead(404)
      response.end('Not found')
      return
    }
    response.writeHead(200, {
      'content-type': contentTypes[extname(filePath)] || 'application/octet-stream',
      'content-length': info.size,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    if (request.method === 'HEAD') response.end()
    else createReadStream(filePath).pipe(response)
  } catch (error) {
    response.writeHead(400)
    response.end(error instanceof Error ? error.message : 'Bad request')
  }
})

await new Promise((resolveListen, rejectListen) => {
  server.once('error', rejectListen)
  server.listen(port, '127.0.0.1', resolveListen)
})

try {
  const timeoutMs = Number(process.env.BROWSER_TEST_TIMEOUT_MS || 5 * 60 * 1000)
  for (const testFile of testFiles) {
    console.log(`\n=== ${testFile} ===`)
    await new Promise((resolveTest, rejectTest) => {
      const child = spawn(process.execPath, [resolve(projectRoot, testFile)], {
        cwd: projectRoot,
        env: { ...process.env, TEST_ORIGIN: origin, APP_PATH: appPath },
        stdio: 'inherit',
      })
      const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs)
      child.once('error', error => {
        clearTimeout(timer)
        rejectTest(error)
      })
      child.once('exit', (code, signal) => {
        clearTimeout(timer)
        if (code === 0) resolveTest()
        else rejectTest(new Error(`${testFile} failed${signal ? ` (${signal})` : ` with exit code ${code}`}`))
      })
    })
  }
  console.log('\nLetterDock browser smoke suite: PASS')
} finally {
  await new Promise(resolveClose => server.close(resolveClose))
}
