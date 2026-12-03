import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'
import { startWithEverything } from './helpers'

// "Hey NEXUS" with the real on-device model: Chromium's fake microphone plays a recording
// (espeak-ng) on a loop. The model is put next to the build by scripts/fetch-wake-model.mjs;
// a build without internet has none, which is only allowed outside CI.
const model = fileURLToPath(new URL('../dist/wake/vosk-model-small-en-us-0.15.tar.gz', import.meta.url))
export const noModel = !existsSync(model) && !process.env.CI

/** test.use() options: the microphone plays e2e/fixtures/[file]. */
export const microphonePlays = (file: string) => ({
  permissions: ['microphone'],
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${fileURLToPath(new URL(`./fixtures/${file}`, import.meta.url))}`],
  },
})

export const listening = /Luistert naar "Hey NEXUS"/

/** NEXUS stays asleep while the microphone plays a [seconds] long recording at least twice. */
export async function expectNoWake(page: Page, seconds: number) {
  await page.addInitScript(() => localStorage.setItem('nexus.ai.wake', '1'))
  await startWithEverything(page)
  await expect(page.getByRole('button', { name: listening })).toBeVisible({ timeout: 60_000 })
  // A wake shows up as NEXUS AI opening.
  await page.waitForTimeout(Math.max(2 * seconds, 10) * 1000 + 500)
  await expect(page.getByRole('textbox', { name: 'Bericht aan NEXUS AI' })).toHaveCount(0)
}
