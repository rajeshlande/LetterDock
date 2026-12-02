import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const githubDir = fileURLToPath(new URL('../.github/', import.meta.url))
function listYamlFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return listYamlFiles(path)
    return /\.ya?ml$/i.test(entry.name) ? [path] : []
  })
}

const yamlFiles = listYamlFiles(githubDir)
assert.ok(yamlFiles.some(path => /[\\/]workflows[\\/].+\.ya?ml$/i.test(path)), 'Expected at least one GitHub Actions workflow')

const violations = []
for (const path of yamlFiles) {
  const text = readFileSync(path, 'utf8')
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const match = line.match(/(?:^|\s)uses:\s*([^\s#]+)/)
    if (!match) continue
    const reference = match[1].replace(/^['"]|['"]$/g, '')
    if (reference.startsWith('./')) continue // Local actions are scanned via their action.yml manifest.
    if (!/^[^@\s]+@[0-9a-f]{40}$/i.test(reference)) {
      violations.push(`${path}:${index + 1}: ${reference}`)
    }
  }
}

assert.deepEqual(violations, [], `GitHub Actions references must be pinned to full commit SHAs:\n${violations.join('\n')}`)
console.log(`GitHub Actions YAML SHA pinning: PASS (${yamlFiles.length} files scanned)`)
