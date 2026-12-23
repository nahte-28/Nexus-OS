import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Snow } from './Snow'
import { setChristmasMode } from './christmasSetting'

afterEach(() => {
  cleanup()
  act(() => setChristmasMode('auto'))
})

describe('Snow', () => {
  it('toont geen sneeuw als het kerstthema uit staat', () => {
    act(() => setChristmasMode('off'))
    render(<Snow />)
    expect(screen.queryByTestId('snow')).toBeNull()
  })

  it('toont sneeuw als het kerstthema aan staat, verborgen voor schermlezers', () => {
    act(() => setChristmasMode('on'))
    render(<Snow />)
    const snow = screen.getByTestId('snow')
    expect(snow.getAttribute('aria-hidden')).toBe('true')
    expect(snow.querySelectorAll('.nx-flake').length).toBe(46)
  })

  it('zet minder vlokken op de telefoon', () => {
    act(() => setChristmasMode('on'))
    render(<Snow quiet />)
    expect(screen.getByTestId('snow').querySelectorAll('.nx-flake').length).toBe(22)
  })
})
