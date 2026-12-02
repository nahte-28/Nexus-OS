import { expect, test } from '@playwright/test'
import { startWithEverything } from './helpers'
import { listening, microphonePlays, noModel } from './wakeHelpers'

test.use(microphonePlays('hey-nexus.wav'))

test('"Hey NEXUS" opens NEXUS AI, with only the on-device model listening', async ({ page }) => {
  test.skip(noModel, 'Geen spraakmodel in deze build (geen internet bij npm run build).')
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.addInitScript(() => localStorage.setItem('nexus.ai.wake', '1'))
  await startWithEverything(page)
  // The indicator shows it listens; the first time includes loading the model.
  await expect(page.getByRole('button', { name: listening })).toBeVisible({ timeout: 60_000 })
  // NEXUS AI opens once the recording says it.
  await expect(page.getByRole('textbox', { name: 'Bericht aan NEXUS AI' })).toBeVisible({ timeout: 30_000 })
  // Only NEXUS's own address was asked for: no sound went anywhere else.
  const origin = new URL(page.url()).origin
  expect(requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([])
})
