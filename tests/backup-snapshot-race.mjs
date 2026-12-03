import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const viteBin = resolve(projectRoot, 'node_modules/vite/bin/vite.js')
const port = Number(process.env.BACKUP_RACE_TEST_PORT || 5190)
const origin = `http://localhost:${port}`
const child = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: projectRoot,
  env: { ...process.env, VITE_BASE_PATH: '/' },
  stdio: ['ignore', 'pipe', 'pipe'],
})

function waitForServer() {
  return new Promise((resolveReady, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error(`Vite did not start. Output:\n${output}`)), 30_000)
    const collect = chunk => {
      output += chunk.toString()
      if (output.includes(`:${port}/`)) {
        clearTimeout(timer)
        resolveReady()
      }
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.once('error', error => {
      clearTimeout(timer)
      reject(error)
    })
    child.once('exit', code => {
      clearTimeout(timer)
      reject(new Error(`Vite exited with code ${code}. Output:\n${output}`))
    })
  })
}

async function stopServer() {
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

let browser
try {
  await waitForServer()
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto(`${origin}/tests/backup-race-harness.html`)
  const valueAfterRestore = await page.evaluate(async () => {
    const backupLib = await import('/src/lib/backup.ts')
    const db = await import('/src/db/index.ts')
    await db.initDb()
    const key = `backup-race-${crypto.randomUUID()}`
    await db.setSettings({ [key]: 'validated snapshot' })
    const backup = await backupLib.exportBackup()
    const row = backup.data.settings.find(setting => setting.key === key)
    if (!row) throw new Error('Test setting missing from backup')

    // restoreBackup snapshots JSON before its first await; mutate the caller-owned
    // object during asynchronous hashing to prove restore consumes the snapshot.
    const restoration = backupLib.restoreBackup(backup, 'replace')
    row.value = 'mutated after validation started'
    await restoration
    return (await db.getSettings())[key]
  })
  assert.equal(valueAfterRestore, 'validated snapshot', 'Restore must use only the validated snapshot')
  assert.deepEqual(pageErrors, [])
  await context.close()
  console.log('Backup restore uses validated snapshot under caller mutation: PASS')
} finally {
  if (browser) await browser.close()
  await stopServer()
}
