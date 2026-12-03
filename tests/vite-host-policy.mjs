import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { request as httpRequest } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const viteBin = resolve(projectRoot, 'node_modules/vite/bin/vite.js')
const additionalHost = 'preview.internal'

async function waitForServer(child, port, timeoutMs = 20_000) {
  let output = ''
  child.stdout.on('data', chunk => { output += chunk.toString() })
  child.stderr.on('data', chunk => { output += chunk.toString() })
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Vite exited with code ${child.exitCode} before becoming ready. Output:\n${output}`)
    }
    try {
      // Probe the actual server using an allowed Host; don't parse Vite's
      // console formatting, which can vary across Windows and CI environments.
      const response = await checkHost(port, 'localhost')
      if (response.statusCode === 200) return
    } catch {
      // Server is not listening yet; retry until the deadline.
    }
    await new Promise(resolveWait => setTimeout(resolveWait, 100))
  }
  throw new Error(`Vite did not become reachable over HTTP on port ${port}. Output:\n${output}`)
}

function checkHost(port, hostname, origin) {
  return new Promise((resolveRequest, reject) => {
    const headers = { host: `${hostname}:${port}` }
    if (origin) headers.origin = origin
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      method: 'GET',
      path: '/',
      headers,
    }, response => {
      response.resume()
      response.once('end', () => resolveRequest({
        statusCode: response.statusCode,
        allowOrigin: response.headers['access-control-allow-origin'],
      }))
    })
    req.once('error', reject)
    req.end()
  })
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  await new Promise(resolveExit => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 5_000)
    child.once('exit', () => {
      clearTimeout(timer)
      resolveExit()
    })
    child.kill('SIGTERM')
  })
}

async function testServer(mode, port) {
  const args = mode === 'dev'
    ? [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort']
    : [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort']
  const child = spawn(process.execPath, args, {
    cwd: projectRoot,
    // This test checks host policy, not deployment base paths. Keep its probe
    // at / even when CI builds the site under /LetterDock/.
    env: { ...process.env, ADDITIONAL_ALLOWED_HOSTS: additionalHost, VITE_BASE_PATH: '/' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    await waitForServer(child, port)
    for (const [hostname, expected] of [
      ['localhost', 200],
      ['app.e2b.app', 200],
      [additionalHost, 200],
      ['unlisted.invalid', 403],
      ['localhost.attacker.invalid', 403],
      ['app.e2b.app.attacker.invalid', 403],
      ['localhost@attacker.invalid', 403],
      ['127.0.0.1', 403],
      ['127.1', 403],
      ['127.0.0.1.', 403],
      ['10.1.2.3', 403],
      ['127%2e0%2e0%2e1', 403],
      ['2130706433', 403],
      ['0x7f000001', 403],
      ['0177.0.0.1', 403],
      ['[::1]', 403],
      ['[0:0:0:0:0:0:0:1]', 403],
      ['[::ffff:127.0.0.1]', 403],
    ]) {
      assert.equal((await checkHost(port, hostname)).statusCode, expected, `${mode} Host: ${hostname}`)
    }
    const crossOrigin = await checkHost(port, 'localhost', 'https://attacker.invalid')
    assert.equal(crossOrigin.statusCode, 200, `${mode} localhost request remains available`)
    assert.equal(crossOrigin.allowOrigin, undefined, `${mode} must not grant cross-origin access`)
  } finally {
    await stop(child)
  }
}

await testServer('dev', 5180)
await testServer('preview', 4180)
console.log('Vite dev/preview host allowlist and direct-IP rejection: PASS')
