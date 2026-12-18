import { describe, expect, it } from 'vitest'
import { formatCountdown, inWords, notchView, parseNotchSize, type NotchInput } from './notch'

const NOW = new Date(2026, 11, 7, 10, 0).getTime()
const MIN = 60_000
const idle: NotchInput = {
  now: NOW,
  notice: null,
  ai: 'idle',
  focus: { phase: 'focus', endsAt: null, remaining: 25 * MIN, total: 25 * MIN, task: '' },
  current: null,
  next: null,
}

describe('notchView', () => {
  it('rests when nothing is going on', () => {
    expect(notchView(idle)).toEqual({ mode: 'rest', label: 'NEXUS', detail: '', progress: null })
  })

  it('shows a notification before everything else', () => {
    const v = notchView({ ...idle, notice: { title: 'Les begint', body: 'Lokaal B1.12' }, ai: 'listening' })
    expect(v).toMatchObject({ mode: 'notice', label: 'Les begint', detail: 'Lokaal B1.12' })
  })

  it('shows NEXUS AI while it listens, thinks or speaks, before a focus round', () => {
    const focus = { ...idle.focus, endsAt: NOW + 10 * MIN }
    expect(notchView({ ...idle, ai: 'thinking', focus })).toMatchObject({ mode: 'ai', label: 'NEXUS AI denkt na' })
  })

  it('counts down a running focus round with its progress', () => {
    const v = notchView({ ...idle, focus: { ...idle.focus, endsAt: NOW + 10 * MIN, task: 'Linux oefenen' } })
    expect(v).toEqual({ mode: 'focus', label: 'Linux oefenen', detail: '10:00', progress: 0.6 })
  })

  it('keeps a paused round in view, but not one that has not started', () => {
    expect(notchView({ ...idle, focus: { ...idle.focus, remaining: 12 * MIN } })).toMatchObject({ mode: 'focus', label: 'Focus', detail: '12:00 · gepauzeerd' })
    expect(notchView({ ...idle, focus: { ...idle.focus, remaining: 25 * MIN } }).mode).toBe('rest')
  })

  it('shows the lesson that is going on, with its progress', () => {
    const v = notchView({ ...idle, current: { title: 'Linux', at: NOW - 30 * MIN, end: NOW + 30 * MIN } })
    expect(v).toMatchObject({ mode: 'event', label: 'Linux', progress: 0.5 })
    expect(v.detail).toMatch(/^tot 10[:.]30$/)
  })

  it('shows the next item only within the hour', () => {
    expect(notchView({ ...idle, next: { title: 'Web tech', at: NOW + 25 * MIN } })).toMatchObject({ mode: 'event', label: 'Web tech', detail: 'over 25 min' })
    expect(notchView({ ...idle, next: { title: 'Web tech', at: NOW + 90 * MIN } }).mode).toBe('rest')
    expect(notchView({ ...idle, next: { title: 'Web tech', at: NOW + 90 * MIN }, lookaheadMin: 120 }).mode).toBe('event')
  })

  it('ignores a focus round whose end has passed', () => {
    expect(notchView({ ...idle, focus: { ...idle.focus, endsAt: NOW - 1000 } }).mode).toBe('rest')
  })
})

describe('words', () => {
  it('formats a countdown and a wait', () => {
    expect(formatCountdown(25 * MIN)).toBe('25:00')
    expect(formatCountdown(61_001)).toBe('01:02')
    expect(formatCountdown(-5)).toBe('00:00')
    expect(inWords(0.2)).toBe('over 1 min')
    expect(inWords(65)).toBe('over 1 u 5 min')
    expect(inWords(120)).toBe('over 2 u')
  })

  it('falls back to the standard size for broken data', () => {
    expect(parseNotchSize('minimal')).toBe('minimal')
    expect(parseNotchSize('edge')).toBe('edge')
    expect(parseNotchSize('boem')).toBe('standard')
    expect(parseNotchSize(undefined)).toBe('standard')
  })
})
