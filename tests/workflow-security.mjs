import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

function nestedYamlLines(text, header, indent) {
  const lines = text.split(/\r?\n/)
  const headerIndex = lines.findIndex(line => line === `${' '.repeat(indent)}${header}`)
  assert.notEqual(headerIndex, -1, `Missing YAML block: ${header}`)
  const children = []
  for (const line of lines.slice(headerIndex + 1)) {
    if (!line.trim()) continue
    const lineIndent = line.match(/^ */)[0].length
    if (lineIndent <= indent) break
    children.push(line.trim())
  }
  return children
}

function assertWorkflowSecurity(input) {
  // Git for Windows may check out YAML with CRLF; normalize before exact policy anchors.
  const workflow = input.replace(/\r\n/g, '\n')
  const topLevelKeys = workflow.split(/\r?\n/).filter(line => line && !/^\s/.test(line))
  assert.ok(topLevelKeys.includes('permissions: {}'), 'Workflow token permissions should default to none')
  assert.deepEqual(nestedYamlLines(workflow, 'on:', 0), [
    'push:', 'branches: [main]', 'pull_request:', 'branches: [main]', 'workflow_dispatch:',
  ], 'Only main push/PR and manual triggers are expected')

  const deployAt = workflow.indexOf('\n  deploy:\n')
  assert.notEqual(deployAt, -1, 'Expected a deploy job')
  const buildAt = workflow.indexOf('\n  build:\n')
  assert.notEqual(buildAt, -1, 'Expected a build job')
  const buildJob = workflow.slice(buildAt, deployAt)
  const deployJob = workflow.slice(deployAt)

  assert.deepEqual(nestedYamlLines(buildJob, 'permissions:', 4), ['contents: read'],
    'Build job should have only read-only contents permission')
  assert.match(buildJob, /uses: actions\/checkout@[0-9a-f]{40}[\s\S]*?persist-credentials: false/,
    'Checkout must not persist its token')
  assert.match(buildJob, /npm ci --ignore-scripts/, 'Dependency installation must skip lifecycle scripts')
  assert.match(buildJob, /npm audit --audit-level=low/, 'CI must audit dependencies')

  assert.match(deployJob, /^    if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'$/m,
    'Deploy job must be limited to non-PR runs on main')
  assert.deepEqual(nestedYamlLines(deployJob, 'permissions:', 4), ['pages: write', 'id-token: write'],
    'Deploy job must declare only Pages and OIDC write permissions')

  const mainOnlyStep = "if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'"
  const publishSteps = buildJob.split(/^      - /m).slice(1).filter(step =>
    /uses: actions\/configure-pages@|name: Archive Pages site|uses: actions\/upload-artifact@/.test(step))
  assert.equal(publishSteps.length, 3, 'Expected the Pages setup, archive, and upload steps')
  for (const step of publishSteps) {
    assert.ok(step.split(/\r?\n/).some(line => line.trim() === mainOnlyStep),
      'Every Pages publication step must be main-only')
  }
}

const workflow = readFileSync(new URL('../.github/workflows/deploy-pages.yml', import.meta.url), 'utf8')
assert.doesNotThrow(() => assertWorkflowSecurity(workflow))
const windowsWorkflow = workflow.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')
assert.doesNotThrow(() => assertWorkflowSecurity(windowsWorkflow),
  'Workflow policy checks must work with Windows CRLF checkouts')

// Ensure the policy checker itself fails closed for common accidental regressions.
assert.throws(() => assertWorkflowSecurity(workflow.replace('permissions: {}', 'permissions:\n  contents: write')),
  'Reject a workflow-wide write permission')
assert.throws(() => assertWorkflowSecurity(workflow.replace('branches: [main]', 'branches: [main, dev]')),
  'Reject a broadened branch trigger')
assert.throws(() => assertWorkflowSecurity(workflow.replace(
  "if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'",
  'if: always()',
)), 'Reject an ungated Pages publication step')
assert.throws(() => assertWorkflowSecurity(workflow.replace(
  'id-token: write', 'id-token: write\n      contents: write',
)), 'Reject extra deploy token scopes')

console.log('GitHub Actions policy and negative regression checks: PASS')
