import { expect, test } from '@playwright/test'
import { startWithEverything } from './helpers'
import { listening, microphonePlays, noModel } from './wakeHelpers'

test.use(microphonePlays('other-words.wav'))

test('other words do not wake NEXUS', async ({ page }) => {
  test.skip(noModel, 'Geen spraakmodel in deze build (geen internet bij npm run build).')
  await page.addInitScript(() => localStorage.setItem('nexus.ai.wake', '1'))
  await startWithEverything(page)
  await expect(page.getByRole('button', { name: listening })).toBeVisible({ timeout: 60_000 })
  // The recording loops a few times meanwhile.
  await page.waitForTimeout(8000)
  await expect(page.getByRole('textbox', { name: 'Bericht aan NEXUS AI' })).toHaveCount(0)
})
