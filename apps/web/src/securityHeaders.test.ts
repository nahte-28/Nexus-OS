import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SANDBOX_PAGE, SANDBOX_POLICY } from './devhub/SandboxFrame'

// The website's security headers in vercel.json: a slip here leaves NEXUS open to being framed or sniffed.
const config = JSON.parse(readFileSync(resolve(__dirname, '../../../vercel.json'), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}

/** The headers Vercel sends for a path: every matching rule, later rules winning. */
function headersFor(url: string): Record<string, string> {
  const path = url.split('?')[0]
  const out: Record<string, string> = {}
  for (const rule of config.headers) if (new RegExp(`^${rule.source}$`).test(path)) for (const h of rule.headers) out[h.key] = h.value
  return out
}

/** One directive of a policy, e.g. "script-src" -> ["'self'", ...]. */
function directive(policy: string, name: string): string[] | undefined {
  const part = policy.split(';').map((p) => p.trim().split(/\s+/)).find(([n]) => n === name)
  return part?.slice(1)
}

describe('security headers', () => {
  const all = headersFor('/')

  it('sends the basics on every page and function', () => {
    for (const path of ['/', '/agenda', '/api/ai', SANDBOX_PAGE, '/download.html', '/assets/vosk.worker-x.js']) {
      const h = headersFor(path)
      expect(h['X-Content-Type-Options']).toBe('nosniff')
      expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
      expect(h['X-Frame-Options']).toBe('SAMEORIGIN')
      expect(directive(h['Content-Security-Policy'], 'frame-ancestors')).toEqual(["'self'"])
    }
  })

  it('only runs NEXUS its own scripts', () => {
    const policy = all['Content-Security-Policy']
    expect(directive(policy, 'default-src')).toEqual(["'self'"])
    // wasm for the "Hey NEXUS" speech model; no inline scripts and no eval.
    expect(directive(policy, 'script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"])
    expect(directive(policy, 'base-uri')).toEqual(["'self'"])
    expect(directive(policy, 'form-action')).toEqual(["'self'"])
    expect(directive(policy, 'frame-src')).not.toContain('https:')
  })

  it('gives widget pages their own policy without network', () => {
    const policy = headersFor(SANDBOX_PAGE)['Content-Security-Policy']
    for (const part of SANDBOX_POLICY.split(';')) expect(policy).toContain(part.trim())
    expect(directive(policy, 'default-src')).toEqual(["'none'"])
    expect(directive(policy, 'connect-src')).toBeUndefined()
    // Widgets keep working offline from the browser cache (the service worker skips sandboxed frames).
    expect(headersFor(SANDBOX_PAGE)['Cache-Control']).toContain('max-age=31536000')
  })

  it('allows eval only in the speech worker of "Hey NEXUS", which can only reach NEXUS itself', () => {
    const worker = headersFor('/assets/vosk.worker-BW8yE1gm.js')['Content-Security-Policy']
    expect(directive(worker, 'script-src')).toContain("'unsafe-eval'")
    expect(directive(worker, 'connect-src')).toEqual(["'self'"])
    for (const path of ['/', '/assets/index-abc.js', '/assets/vosk-abc.js']) {
      expect(directive(headersFor(path)['Content-Security-Policy'], 'script-src')).not.toContain("'unsafe-eval'")
    }
  })

  it('keeps the microphone (Spraaknotitie) and location (Weer) for NEXUS itself', () => {
    const policy = all['Permissions-Policy']
    expect(policy).toContain('microphone=(self)')
    expect(policy).toContain('geolocation=(self)')
    expect(policy).toContain('camera=()')
  })
})
