import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

describe('Vercel functions', () => {
  it('stays within the 12 functions the Hobby plan allows (files starting with _ are helpers)', () => {
    const dir = fileURLToPath(new URL('../../../api/', import.meta.url))
    const routes = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.startsWith('_') && !f.endsWith('.d.ts'))
    expect(routes.length).toBeLessThanOrEqual(12)
  })
})
