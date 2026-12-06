import { expect, test } from '@playwright/test'
import { isMobile, openApp, startWithEverything, trackErrors } from './helpers'

// vite preview sends the headers from vercel.json (vite.config.ts), so this runs under the real policy.

test('de webversie heeft een strenge content-policy en eigen widgets werken nog', async ({ page }) => {
  const errors = trackErrors(page)
  const res = await page.goto('/')
  expect(res?.headers()['content-security-policy']).toContain("script-src 'self'")
  await startWithEverything(page)

  await openApp(page, 'Developer Hub')
  const hub = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Developer Hub' })
  await hub.getByRole('button', { name: 'Voorbeeldproject maken' }).click()
  await hub.getByRole('tab', { name: 'Sandbox' }).click()
  // The sample widget asks NEXUS for deadlines and writes the count into its own page.
  const widget = hub.frameLocator('iframe[title="Sandbox"]')
  await expect(widget.getByText(/deadlines? deze week/)).toBeVisible()
  await expect(hub.getByText(/agenda\.deadlines: /)).toBeVisible()
  // Nothing NEXUS needs was blocked so far (trackErrors also collects policy violations).
  expect(errors).toEqual([])

  // A widget still cannot reach the network: its page has its own policy without connect-src.
  const frame = page.frames().find((f) => f.url().includes('/sandbox.html'))!
  const reached = await frame.evaluate(() => fetch('https://example.com').then(() => true, () => false))
  expect(reached).toBe(false)

  // An inline script NEXUS did not ship is refused on NEXUS itself.
  const ran = await page.evaluate(() => {
    const s = document.createElement('script')
    s.textContent = 'window.__injected = true'
    document.body.append(s)
    return (window as unknown as { __injected?: boolean }).__injected === true
  })
  expect(ran).toBe(false)
})
