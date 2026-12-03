import { test } from '@playwright/test'
import { expectNoWake, microphonePlays, noModel } from './wakeHelpers'

// English that sounds a bit like "Hey NEXUS" (espeak-ng): "the next is the weather in Texas"
// once woke NEXUS in CI. Dutch speech: wakeOtherDutch.e2e.ts.
test.use(microphonePlays('other-words.wav'))

test('other words do not wake NEXUS', async ({ page }) => {
  test.skip(noModel, 'Geen spraakmodel in deze build (geen internet bij npm run build).')
  await expectNoWake(page, 2.4)
})
