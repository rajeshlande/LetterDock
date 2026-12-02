import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const workflow = readFileSync(new URL('../.github/workflows/deploy-pages.yml', import.meta.url), 'utf8')
const deployAt = workflow.indexOf('\n  deploy:\n')
assert.notEqual(deployAt, -1, 'Expected a deploy job')
const buildJob = workflow.slice(workflow.indexOf('\n  build:\n'), deployAt)
const deployJob = workflow.slice(deployAt)

assert.match(workflow, /^permissions: \{\}$/m, 'Workflow token permissions should default to none')
assert.match(workflow, /^on:\n  push:\n    branches: \[main\]/m, 'Push deployment must be limited to main')
assert.match(workflow, /^  pull_request:\n    branches: \[main\]/m, 'PR verification must target main')
assert.match(buildJob, /^    permissions:\n      contents: read\s*$/m, 'Build job should have read-only contents permission')
assert.match(buildJob, /uses: actions\/checkout@[0-9a-f]{40}[\s\S]*?persist-credentials: false/, 'Checkout must not persist its token')
assert.match(buildJob, /npm ci --ignore-scripts/, 'Dependency installation must skip lifecycle scripts')
assert.match(buildJob, /npm audit --audit-level=low/, 'CI must audit dependencies')

assert.match(deployJob, /^    if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'$/m,
  'Deploy job must be limited to non-PR runs on main')
assert.match(deployJob, /^    permissions:\n      pages: write\n      id-token: write\s*$/m,
  'Deploy job must declare only Pages and OIDC write permissions')
const mainOnlyStep = "if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'"
assert.ok(buildJob.split(mainOnlyStep).length - 1 >= 3,
  'Every Pages configure/archive/upload step must be main-only')

console.log('GitHub Actions permissions, checkout and main-only deployment policy: PASS')
