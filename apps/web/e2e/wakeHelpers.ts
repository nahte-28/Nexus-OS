import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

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
