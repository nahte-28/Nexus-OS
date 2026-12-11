import { describe, expect, it } from 'vitest'
import { MICA_KEY, micaAvailable, micaWanted, setMica } from './mica'

describe('mica in the browser', () => {
  it('is not available outside the Windows app and does nothing', async () => {
    expect(micaAvailable).toBe(false)
    expect(await setMica(true)).toBe(false)
    expect(localStorage.getItem(MICA_KEY)).toBeNull()
    expect(micaWanted()).toBe(false)
  })
})
