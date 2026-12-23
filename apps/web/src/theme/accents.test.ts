import { describe, expect, it } from 'vitest'
import { SEASONS } from '@nexus/core'
import { applyAccent } from './accents'

describe('applyAccent', () => {
  it('zet het accent van het profiel', () => {
    const root = document.createElement('div')
    applyAccent('green', 'pulse', root)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('#4ade80')
  })

  it('wist het accent zonder profielaccent', () => {
    const root = document.createElement('div')
    applyAccent('green', 'pulse', root)
    applyAccent(null, 'pulse', root)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('')
  })

  it('geeft het feest zijn eigen accent, ook boven een profielaccent', () => {
    const root = document.createElement('div')
    const christmas = SEASONS.find((x) => x.id === 'christmas')!
    applyAccent('green', 'pulse', root, christmas)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('#f87171')
    applyAccent(null, 'focus', root, christmas)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('#b91c1c')
    applyAccent('green', 'pulse', root, null)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('#4ade80')
  })
})
