import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openApp, startWithEverything, trackErrors } from './helpers'

test('hele dag uit Google Agenda staat bovenaan de dag, in de Agenda en op het dashboard', async ({ page }) => {
  const errors = trackErrors(page)
  await page.addInitScript(() => {
    if (window !== window.top || sessionStorage.getItem('e2e.allday')) return
    sessionStorage.setItem('e2e.allday', '1')
    const day = (offset: number) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    localStorage.setItem(
      'nexus.profiles',
      JSON.stringify({
        googleUrl: 'https://calendar.google.com/calendar/ical/x/private-y/basic.ics',
        googleSyncedAt: Date.now(),
        googleAllDay: [{ date: day(0), end: day(2), subject: 'Skireis' }],
      }),
    )
  })
  await startWithEverything(page)
  await expect(page.getByText('Hele dag: Skireis').first()).toBeVisible()
  await openApp(page, 'Agenda')
  const today = page.getByRole('region', { name: 'Vandaag' })
  await expect(today.getByText('Skireis', { exact: true })).toBeVisible()
  // A screen reader hears that it lasts the whole day, and until when.
  await expect(today.getByText(/^Hele dag: Skireis, tot /)).toBeAttached()
  await expect(page.getByRole('region', { name: 'Morgen' }).getByText('Skireis', { exact: true })).toBeVisible()
  const r = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).withTags(['wcag2a', 'wcag2aa']).exclude('iframe').analyze()
  expect(r.violations.map((v) => v.id)).toEqual([])
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${test.info().project.name}.png` })
  expect(errors).toEqual([])
})
