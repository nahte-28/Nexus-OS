import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// .env.example lists every setting; a new env('X') or process.env.X in api/*.ts must be listed there.
const root = resolve(__dirname, '../../..')
const example = readFileSync(resolve(root, '.env.example'), 'utf8')
const api = resolve(root, 'api')

function namesUsedInApi(): Set<string> {
  const names = new Set<string>()
  for (const file of readdirSync(api)) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
    const code = readFileSync(resolve(api, file), 'utf8')
    for (const m of code.matchAll(/(?:\benv\(['"]|process\.env\.)([A-Z][A-Z0-9_]+)/g)) names.add(m[1])
  }
  // Set by the function itself for date math, not a setting.
  names.delete('TZ')
  return names
}

describe('.env.example', () => {
  it('lists every setting the server functions read', () => {
    const used = [...namesUsedInApi()]
    expect(used.length).toBeGreaterThan(5)
    for (const name of used) expect(example, name).toMatch(new RegExp(`^#? ?${name}=`, 'm'))
  })

  it('holds no real values: only VITE_ placeholders, the rest commented out and empty or an example', () => {
    for (const line of example.split('\n')) {
      const m = line.match(/^(#? ?)([A-Z][A-Z0-9_]+)=(.*)$/)
      if (!m) continue
      const [, comment, name, value] = m
      if (name.startsWith('VITE_') && !comment) expect(value, name).toMatch(/your-/)
      else if (name.startsWith('VITE_')) expect(value, name).toBe('')
      else {
        expect(comment, name).not.toBe('')
        expect(value === '' || /example\.com/.test(value), name).toBe(true)
      }
    }
  })
})
