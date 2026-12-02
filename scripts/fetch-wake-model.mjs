// "Hey NEXUS" (apps/web/src/ai/wake.ts) needs a small English speech model next to the app. It is
// 41 MB, so it is not committed: the build downloads it once (cached in node_modules/.cache),
// checks its SHA-256 and copies it into apps/web/dist/wake/. Model: Vosk small en-us 0.15 by Alpha
// Cephei (Apache 2.0), packed as .tar.gz by the vosk-browser project.
// On Vercel a failed download fails the build; elsewhere (no internet) it only warns.
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'

const NAME = 'vosk-model-small-en-us-0.15.tar.gz'
const URL = `https://raw.githubusercontent.com/ccoreilly/vosk-browser/gh-pages/models/${NAME}`
const SHA256 = 'f0b24bb92a48ca575b6a96500d6b543f0f079c573dfe85bbe16001fc0404e1d8'
const cache = `node_modules/.cache/nexus-wake/${NAME}`
const target = `apps/web/dist/wake/${NAME}`

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

async function cached() {
  if (existsSync(cache) && sha256(await readFile(cache)) === SHA256) return true
  const response = await fetch(URL)
  if (!response.ok) throw new Error(`download mislukt: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  const got = sha256(data)
  if (got !== SHA256) throw new Error(`verkeerde SHA-256 ${got}`)
  await mkdir('node_modules/.cache/nexus-wake', { recursive: true })
  await writeFile(`${cache}.part`, data)
  await rename(`${cache}.part`, cache)
  return true
}

try {
  await cached()
  await mkdir('apps/web/dist/wake', { recursive: true })
  await copyFile(cache, target)
  console.log(`Spraakmodel voor "Hey NEXUS" klaar: ${target}`)
} catch (error) {
  const message = `Spraakmodel voor "Hey NEXUS" niet opgehaald (${error.message})`
  if (process.env.VERCEL) {
    console.error(message)
    process.exit(1)
  }
  console.warn(`${message}; "Hey NEXUS" werkt niet in deze build.`)
}
