import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const githubDir = join(projectRoot, '.github')
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', 'out', 'target'])

function listFiles(directory, predicate) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return ignoredDirectories.has(entry.name) ? [] : listFiles(path, predicate)
    return predicate(entry.name) ? [path] : []
  })
}

const githubYamlFiles = listFiles(githubDir, name => /\.ya?ml$/i.test(name))
assert.ok(githubYamlFiles.some(path => /[\\/]workflows[\\/].+\.ya?ml$/i.test(path)), 'Expected at least one GitHub Actions workflow')
const rootActionManifests = listFiles(projectRoot, name => /^action\.ya?ml$/i.test(name))
const filesToScan = [...new Set([...githubYamlFiles, ...rootActionManifests])]

const violations = []
for (const path of filesToScan) {
  const text = readFileSync(path, 'utf8')
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const match = line.match(/(?:^|\s)uses:\s*([^\s#]+)/)
    if (!match) continue
    const reference = match[1].replace(/^['"]|['"]$/g, '')
    if (reference.startsWith('./')) continue // Local actions are checked through their manifests.
    if (!/^[^@\s]+@[0-9a-f]{40}$/i.test(reference)) {
      violations.push(`${relative(projectRoot, path)}:${index + 1}: ${reference}`)
    }
  }
}

assert.deepEqual(violations, [], `GitHub Actions references must be pinned to full commit SHAs:\n${violations.join('\n')}`)
console.log(`GitHub Actions YAML SHA pinning: PASS (${filesToScan.length} files scanned)`)
