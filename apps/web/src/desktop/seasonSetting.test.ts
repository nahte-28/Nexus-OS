import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

async function choiceWith(old: string | null, next: string | null) {
  localStorage.clear()
  if (old) localStorage.setItem('nexus.christmas', old)
  if (next) localStorage.setItem('nexus.season', next)
  vi.resetModules()
  const m = await import('./seasonSetting')
  return renderHook(() => m.useSeasonChoice()).result.current
}

describe('seasonSetting', () => {
  beforeEach(() => localStorage.clear())

  it('neemt de oude kerstkeuze over', async () => {
    expect(await choiceWith('on', null)).toBe('christmas')
    expect(await choiceWith('off', null)).toBe('off')
    expect(await choiceWith('auto', null)).toBe('auto')
    expect(await choiceWith(null, null)).toBe('auto')
  })

  it('laat de nieuwe keuze voorgaan', async () => {
    expect(await choiceWith('on', 'easter')).toBe('easter')
  })
})
