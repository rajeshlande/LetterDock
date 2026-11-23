import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Verify shell sizing and platform-aware mobile navigation on a wide viewport.
// Narrow desktop windows still use CSS breakpoints as the responsive fallback.
const origin = process.env.TEST_ORIGIN ?? 'http://127.0.0.1:4173'
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/)
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] })
const base = `${origin}/LetterDock/#/`
const cases = [
  { name: 'desktop', platform: 'desktop', userAgent: undefined, macTouch: false },
  { name: 'iOS', platform: 'ios', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' },
  { name: 'iPadOS desktop-mode', platform: 'ios', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', macTouch: true },
  { name: 'Android', platform: 'android', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
]
try {
  for (const scenario of cases) {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      serviceWorkers: 'block',
      ...(scenario.userAgent ? { userAgent: scenario.userAgent } : {}),
    })
    if (scenario.macTouch) {
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'platform', { configurable: true, value: 'MacIntel' })
        Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 })
      })
    }
    const page = await context.newPage()
    await page.goto(`${base}upload`)
    const shell = page.getByTestId('app-shell')
    await shell.waitFor()
    const root = page.locator('[data-device]')
    await page.waitForFunction(expected => document.querySelector('[data-device]')?.getAttribute('data-device') === expected, scenario.platform)
    const shellBounds = await shell.boundingBox()
    assert.ok(shellBounds, `${scenario.name} shell is visible`)
    assert.equal(Math.round(shellBounds.x), 0, `${scenario.name} shell starts at viewport edge`)
    assert.equal(Math.round(shellBounds.width), 1366, `${scenario.name} shell uses full viewport width`)
    assert.ok(shellBounds.height >= 900, `${scenario.name} shell fills viewport height`)
    const sidebar = page.getByTestId('desktop-sidebar')
    const mobileNav = page.locator('nav.fixed[aria-label]')
    assert.equal(await sidebar.isVisible(), scenario.platform === 'desktop', `${scenario.name} sidebar mode`)
    assert.equal(await mobileNav.isVisible(), scenario.platform !== 'desktop', `${scenario.name} mobile navigation mode`)
    assert.equal(await root.getAttribute('data-mobile-platform'), String(scenario.platform !== 'desktop'))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${scenario.name} horizontal overflow`)
    await context.close()
  }

  // CSS breakpoint fallback: a narrow window still gets mobile navigation even
  // when the browser platform reports desktop.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.goto(`${base}upload`)
  await page.getByTestId('app-shell').waitFor()
  assert.equal(await page.getByTestId('desktop-sidebar').isVisible(), false)
  assert.equal(await page.locator('nav.fixed[aria-label]').isVisible(), true)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await context.close()
  console.log('iOS, iPadOS, Android and desktop shell selection/full-screen layout: PASS')
} finally {
  await browser.close()
}
