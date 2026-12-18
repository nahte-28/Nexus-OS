import { describe, expect, it } from 'vitest'
import { OVERLAY_KEY, OVERLAY_PLACE_KEY, overlayAvailable, overlayPlace, overlayWanted, parseOverlayPlace, setOverlay, setOverlayPlace } from './overlay'

describe('overlay in the browser', () => {
  it('is not available outside the Windows app and does nothing', async () => {
    expect(overlayAvailable).toBe(false)
    expect(await setOverlay(true)).toBe(false)
    // Nothing was saved, so it cannot come back unasked.
    expect(localStorage.getItem(OVERLAY_KEY)).toBeNull()
    expect(overlayWanted()).toBe(false)
  })
})

describe('overlay place', () => {
  it('defaults to bottom right and ignores unknown values', () => {
    expect(parseOverlayPlace(undefined)).toBe('bottom-right')
    expect(parseOverlayPlace('boem')).toBe('bottom-right')
    expect(parseOverlayPlace('top-left')).toBe('top-left')
    expect(overlayPlace()).toBe('bottom-right')
  })

  it('remembers the place', () => {
    setOverlayPlace('bottom-left')
    expect(localStorage.getItem(OVERLAY_PLACE_KEY)).toBe('bottom-left')
    expect(overlayPlace()).toBe('bottom-left')
    localStorage.removeItem(OVERLAY_PLACE_KEY)
  })
})
