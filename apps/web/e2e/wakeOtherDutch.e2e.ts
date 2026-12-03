import { test } from '@playwright/test'
import { expectNoWake, microphonePlays, noModel } from './wakeHelpers'

// Dutch with "hé", "niks", "next week" and "zes snacks" in it (espeak-ng, nl), 9.4 s.
test.use(microphonePlays('other-words-nl.wav'))

test('Dutch speech does not wake NEXUS', async ({ page }) => {
  test.skip(noModel, 'Geen spraakmodel in deze build (geen internet bij npm run build).')
  await expectNoWake(page, 9.4)
})
