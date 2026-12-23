import { describe, expect, it } from 'vitest'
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

  it('geeft het kerstthema rood, ook boven een profielaccent', () => {
    const root = document.createElement('div')
    applyAccent('green', 'pulse', root, true)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('#f87171')
    applyAccent(null, 'focus', root, true)
    expect(root.style.getPropertyValue('--nx-accent')).toBe('#b91c1c')
  })
})
