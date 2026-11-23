import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Small, dummy-data layout smoke check based on the wshobson responsive-design
// skill: mobile-first intrinsic grids, bounded content, and checks across
// phone, tablet, and desktop widths. Keep this on the local production preview.
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const base = `${origin}/LetterDock/#/`
  await page.goto(`${base}upload`)
  await page.getByRole('button', { name: /demo/i }).click({ timeout: 120000 })
  await page.waitForURL(/#\/generate/, { timeout: 120000 })

  const routes = ['generate', 'templates', 'templates/new', 'history', 'settings', 'upload', '']
  for (const width of [320, 360, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    for (const route of routes) {
      await page.goto(`${base}${route}`)
      await page.locator('main').waitFor()
      await page.waitForTimeout(120)
      const result = await page.evaluate(() => {
        const generateGrid = [...document.querySelectorAll('main .grid')]
          .find(el => el.className.includes('md:grid-cols-2') && el.className.includes('xl:grid-cols-'))
        const bounds = element => {
          const rect = element.getBoundingClientRect()
          return { left: rect.left, right: rect.right }
        }
        const parent = generateGrid ? bounds(generateGrid) : null
        const cards = generateGrid
          ? [...generateGrid.children].map(bounds)
          : []
        return {
          viewport: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          parent,
          cards,
        }
      })
      assert.ok(result.documentWidth <= width, `${route || 'dashboard'} overflows viewport at ${width}px: ${JSON.stringify(result)}`)
      assert.ok(result.bodyWidth <= width, `${route || 'dashboard'} body overflows at ${width}px: ${JSON.stringify(result)}`)
      if (route === 'generate') {
        assert.ok(result.parent, 'Generate choices grid is present')
        for (const card of result.cards) {
          assert.ok(card.left >= result.parent.left - 1 && card.right <= result.parent.right + 1,
            `Generate choice card escapes its responsive grid at ${width}px: ${JSON.stringify(result)}`)
        }
      }
    }
  }

  // Devanagari UI labels are longer; confirm the phone layout still stays in bounds.
  await page.setViewportSize({ width: 320, height: 850 })
  for (const language of ['en', 'mr', 'hi']) {
    await page.locator('header select').selectOption(language)
    await page.goto(`${base}generate`)
    await page.waitForTimeout(150)
    const bounds = await page.locator('main .grid').evaluateAll(grids => {
      const grid = grids.find(element => element.className.includes('md:grid-cols-2') && element.className.includes('xl:grid-cols-'))
      if (!grid) throw new Error('Generate choices grid is missing')
      const parent = grid.getBoundingClientRect()
      return [...grid.children].map(child => {
        const rect = child.getBoundingClientRect()
        return { left: rect.left, right: rect.right, gridLeft: parent.left, gridRight: parent.right }
      })
    })
    for (const card of bounds) {
      assert.ok(card.left >= card.gridLeft - 1 && card.right <= card.gridRight + 1,
        `Generate card overflows at 320px in ${language}: ${JSON.stringify(card)}`)
    }
  }
  assert.deepEqual(errors, [])
  console.log('Responsive layouts across phone, tablet, desktop and EN/MR/HI: PASS')
} finally {
  await browser.close()
}
