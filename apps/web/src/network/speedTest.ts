// Snelheidstest for Netwerkcheck: measures against Cloudflare's speed test servers
// (speed.cloudflare.com), which allow it from any page. NEXUS sends nothing about you; the
// server only sees your IP address, as with any website.
import { mbps, median, type SpeedResult } from '@nexus/core'

const BASE = 'https://speed.cloudflare.com'
const DOWN_BYTES = 25_000_000
const UP_BYTES = 8_000_000
/** Stops a step after this long and uses what it measured. */
const STEP_LIMIT_MS = 12_000

export type SpeedPhase = 'ping' | 'down' | 'up'

export interface SpeedProgress {
  phase: SpeedPhase
  /** Mbit/s so far, 0 while pinging. */
  value: number
}

async function ping(signal: AbortSignal): Promise<number> {
  const times: number[] = []
  for (let i = 0; i < 6; i++) {
    const start = performance.now()
    const r = await fetch(`${BASE}/__down?bytes=0&r=${Math.random()}`, { cache: 'no-store', signal })
    await r.arrayBuffer()
    // The first one also opens the connection.
    if (i > 0) times.push(performance.now() - start)
  }
  return median(times)
}

async function download(signal: AbortSignal, onValue: (v: number) => void): Promise<number> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), STEP_LIMIT_MS)
  const onAbort = () => stop.abort()
  signal.addEventListener('abort', onAbort)
  const start = performance.now()
  let bytes = 0
  try {
    const r = await fetch(`${BASE}/__down?bytes=${DOWN_BYTES}&r=${Math.random()}`, { cache: 'no-store', signal: stop.signal })
    const reader = r.body?.getReader()
    if (!reader) {
      bytes = (await r.arrayBuffer()).byteLength
    } else {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.byteLength
        onValue(mbps(bytes, performance.now() - start))
      }
    }
  } catch (e) {
    // Out of time: use what came in. Stopped by the person or offline: give up.
    if (signal.aborted || bytes === 0) throw e
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', onAbort)
  }
  return mbps(bytes, performance.now() - start)
}

async function upload(signal: AbortSignal): Promise<number> {
  // text/plain and no-cors keep it a simple request: no preflight, and the timing is the upload.
  const body = new Blob([new Uint8Array(UP_BYTES)], { type: 'text/plain' })
  const start = performance.now()
  await fetch(`${BASE}/__up?r=${Math.random()}`, { method: 'POST', body, mode: 'no-cors', cache: 'no-store', signal })
  return mbps(UP_BYTES, performance.now() - start)
}

/** Ping, then download, then upload. Throws when offline or stopped. */
export async function runSpeedTest(onProgress: (p: SpeedProgress) => void, signal: AbortSignal): Promise<SpeedResult> {
  onProgress({ phase: 'ping', value: 0 })
  const p = await ping(signal)
  onProgress({ phase: 'down', value: 0 })
  const down = await download(signal, (value) => onProgress({ phase: 'down', value }))
  onProgress({ phase: 'up', value: 0 })
  const up = await upload(signal)
  return { at: Date.now(), down, up, ping: p }
}
