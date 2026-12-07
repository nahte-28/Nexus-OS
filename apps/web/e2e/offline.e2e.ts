import { expect, test } from '@playwright/test'
import { openApp, isMobile, startWithEverything, trackErrors } from './helpers'

test('starts without internet, says so and keeps a new note', async ({ page, context }) => {
  const errors = trackErrors(page)
  await startWithEverything(page)
  // The service worker keeps the app on the device; wait until it handles this page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }))
  })

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('status').filter({ hasText: 'Offline.' })).toBeVisible()

  await openApp(page, 'Notities')
  await page.getByRole('button', { name: 'Nieuw', exact: true }).click()
  await page.getByLabel('Inhoud').fill('Geschreven zonder internet')
  await page.waitForTimeout(500)

  await page.reload()
  await openApp(page, 'Notities')
  const view = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Notities' })
  await expect(view.getByText('Geschreven zonder internet').first()).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByText('Offline.')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('an own widget keeps working without internet once it ran', async ({ page, context }) => {
  await startWithEverything(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }))
  })
  const sandbox = async () => {
    await openApp(page, 'Developer Hub')
    const hub = isMobile(page) ? page.locator('main') : page.getByRole('dialog', { name: 'Developer Hub' })
    return hub
  }
  let hub = await sandbox()
  await hub.getByRole('button', { name: 'Voorbeeldproject maken' }).click()
  await hub.getByRole('tab', { name: 'Sandbox' }).click()
  await expect(hub.frameLocator('iframe[title="Sandbox"]').getByText(/deadlines? deze week/)).toBeVisible()

  // The widget page is not handled by the service worker (sandboxed frame); the browser cache keeps it.
  await context.setOffline(true)
  await page.reload()
  hub = await sandbox()
  await hub.getByRole('tab', { name: 'Sandbox' }).click()
  await expect(hub.frameLocator('iframe[title="Sandbox"]').getByText(/deadlines? deze week/)).toBeVisible()
})
