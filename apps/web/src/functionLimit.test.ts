import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('Vercel functions', () => {
  it('stays within the 12 functions the Hobby plan allows (files starting with _ are helpers)', () => {
    const dir = resolve(process.cwd(), '../../api')
    const routes = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.startsWith('_') && !f.endsWith('.d.ts'))
    expect(routes.length).toBeLessThanOrEqual(12)
  })
})
