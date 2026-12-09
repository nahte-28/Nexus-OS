import { describe, expect, it } from 'vitest'
import { OVERLAY_KEY, overlayAvailable, overlayWanted, setOverlay } from './overlay'

describe('overlay in the browser', () => {
  it('is not available outside the Windows app and does nothing', async () => {
    expect(overlayAvailable).toBe(false)
    expect(await setOverlay(true)).toBe(false)
    // Nothing was saved, so it cannot come back unasked.
    expect(localStorage.getItem(OVERLAY_KEY)).toBeNull()
    expect(overlayWanted()).toBe(false)
  })
})
