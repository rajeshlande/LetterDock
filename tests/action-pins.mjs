import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
const workflowsDir = new URL('../.github/workflows/', import.meta.url)
const workflowFiles = readdirSync(workflowsDir).filter(name => /\.ya?ml$/i.test(name))
assert.ok(workflowFiles.length > 0, 'Expected at least one GitHub Actions workflow')

const violations = []
for (const filename of workflowFiles) {
  const text = readFileSync(new URL(filename, workflowsDir), 'utf8')
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const match = line.match(/(?:^|\s)uses:\s*([^\s#]+)/)
    if (!match) continue
    const reference = match[1].replace(/^['"]|['"]$/g, '')
    if (reference.startsWith('./')) continue
    if (!/^[^@\s]+@[0-9a-f]{40}$/i.test(reference)) {
      violations.push(`${filename}:${index + 1}: ${reference}`)
    }
  }
}

assert.deepEqual(violations, [], `GitHub Actions references must be pinned to full commit SHAs:\n${violations.join('\n')}`)
console.log(`GitHub Actions SHA pinning: PASS (${workflowFiles.length} workflow file${workflowFiles.length === 1 ? '' : 's'})`)
