import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THEME_COLORS } from './theme/ThemeContext'

// Werkbank Design System 2.0: colours come from the nx-* tokens so Focus and Pulse both work.
// The Agenda's calendar colours are picked by the user and may use the Tailwind palette; they live
// on their own in apps/calendarColors.ts so the rest of the Agenda is checked like any other file.
const ROOT = join(__dirname)
const ALLOWED = new Set(['apps/calendarColors.ts'])

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : []
  })
}

describe('Werkbank design system', () => {
  it('uses status tokens instead of Tailwind palette colours', () => {
    // Also catches one-sided borders (border-l-sky-500) and every Tailwind hue.
    const palette = /\b(?:bg|text|border(?:-[trblxyse])?|ring|fill|stroke|outline|decoration|from|to|via)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/g
    const offenders = files(ROOT)
      .map((f) => relative(ROOT, f))
      .filter((f) => !ALLOWED.has(f))
      .flatMap((f) => (readFileSync(join(ROOT, f), 'utf8').match(palette) ?? []).map((m) => `${f}: ${m}`))
    expect(offenders).toEqual([])
  })

  it('leaves vendor prefixes for backdrop-filter to the bundler', () => {
    // Written by hand next to the standard property, the minifier kept only the -webkit- one, and
    // Chromium (Chrome, Edge, the Windows app) lost every blur: Pulse tiles showed sharp traces.
    const css = readFileSync(join(ROOT, 'index.css'), 'utf8')
    expect(css).not.toContain('-webkit-backdrop-filter')
    expect(css).toContain('backdrop-filter: blur(var(--nx-blur))')
  })

  it('never animates every property', () => {
    const offenders = files(ROOT).filter((f) => readFileSync(f, 'utf8').includes('transition-all'))
    expect(offenders).toEqual([])
  })

  it('keeps the theme colours in code the same as --nx-bg in index.css', () => {
    const css = readFileSync(join(ROOT, 'index.css'), 'utf8')
    const bg = (selector: string) => css.slice(css.indexOf(selector)).match(/--nx-bg:\s*(#[0-9a-f]{6})/i)?.[1]
    expect(bg("[data-theme='focus']")).toBe(THEME_COLORS.focus)
    expect(bg("[data-theme='pulse']")).toBe(THEME_COLORS.pulse)
  })
})
