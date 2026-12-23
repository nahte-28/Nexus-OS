import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { SEASONS } from '@nexus/core'
import { SeasonFx } from './SeasonFx'
import { setSeasonChoice } from './seasonSetting'

afterEach(() => {
  cleanup()
  act(() => setSeasonChoice('auto'))
})

describe('SeasonFx', () => {
  it('toont niets als de feestthema’s uit staan', () => {
    act(() => setSeasonChoice('off'))
    render(<SeasonFx />)
    expect(screen.queryByTestId('season-fx')).toBeNull()
  })

  it('toont de vormpjes van het gekozen feest, verborgen voor schermlezers', () => {
    act(() => setSeasonChoice('christmas'))
    render(<SeasonFx />)
    const fx = screen.getByTestId('season-fx')
    expect(fx.getAttribute('aria-hidden')).toBe('true')
    expect(fx.getAttribute('data-season')).toBe('christmas')
    expect(fx.querySelectorAll('.nx-flake').length).toBe(SEASONS.find((s) => s.id === 'christmas')!.count)
  })

  it('laat alleen sneeuw opstapelen', () => {
    act(() => setSeasonChoice('christmas'))
    const { unmount } = render(<SeasonFx />)
    expect(screen.getByTestId('season-pile').tagName).toBe('CANVAS')
    unmount()
    act(() => setSeasonChoice('valentine'))
    render(<SeasonFx />)
    expect(screen.queryByTestId('season-pile')).toBeNull()
  })

  it('legt de sneeuw op de telefoon als vaste laag boven de tabbalk', () => {
    act(() => setSeasonChoice('christmas'))
    render(<SeasonFx quiet />)
    expect(screen.getByTestId('season-pile').tagName.toLowerCase()).toBe('svg')
  })

  it('geeft Valentijn hartjes die opstijgen', () => {
    act(() => setSeasonChoice('valentine'))
    render(<SeasonFx />)
    const first = screen.getByTestId('season-fx').querySelector('.nx-flake')!
    expect(first.getAttribute('data-shape')).toBe('heart')
    expect(first.getAttribute('data-rise')).toBe('true')
  })

  it('zet de helft op de telefoon', () => {
    act(() => setSeasonChoice('easter'))
    render(<SeasonFx quiet />)
    expect(screen.getByTestId('season-fx').querySelectorAll('.nx-flake').length).toBe(12)
  })
})
